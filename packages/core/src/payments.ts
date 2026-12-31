/**
 * Card payments through Stripe Checkout (ADR 0005). SeatSense's own Stripe account takes the payment;
 * paying organisers (by hand, or later Stripe Connect) is a separate step that doesn't change this flow.
 *
 * Without STRIPE_SECRET_KEY the app stays in test mode: checkout records a paid order directly and
 * says so on screen. STRIPE_API_URL points the client at a stand-in server in tests only.
 *
 * Docs: https://docs.stripe.com/api/checkout/sessions/create, https://docs.stripe.com/webhooks
 */
import Stripe from "stripe";
import { db } from "./db";
import { appUrl } from "./email";
import { HoldExpiredError, issueTickets, liveHold } from "./orders";
import { autoRefund } from "./refunds";
import { fulfilShare } from "./share-payments";
import { chargeFor } from "./promos";
import { HOLD_MINUTES } from "./seatlogic";

export const paymentsLive = () => Boolean(process.env["STRIPE_SECRET_KEY"]);

/** Stripe needs a Checkout Session to stay open at least 30 minutes; seats stay held a little longer than that. */
export const CHECKOUT_MINUTES = 31;
const HOLD_WHILE_PAYING_MINUTES = 35;

let client: Stripe | null = null;
let clientKey = "";
export function stripe(): Stripe {
  const key = process.env["STRIPE_SECRET_KEY"];
  if (!key) throw new Error("Stripe isn't connected yet");
  const override = process.env["STRIPE_API_URL"];
  if (!client || clientKey !== `${key}|${override}`) {
    const u = override ? new URL(override) : null;
    client = new Stripe(key, {
      maxNetworkRetries: 2,
      timeout: 15_000,
      ...(u ? { host: u.hostname, port: u.port, protocol: u.protocol.replace(":", "") as "http" | "https" } : {}),
    });
    clientKey = `${key}|${override}`;
  }
  return client;
}

export class PaymentsUnavailableError extends Error {
  constructor() {
    super("Card payments aren't available right now. Your seats are still held, so try again in a moment.");
  }
}

/**
 * Starts a card payment for a hold: records the order as awaiting payment, keeps the seats held while
 * the fan is on Stripe, and returns the Stripe page to send them to.
 */
export async function startCardCheckout(input: { holdId: string; userId: string; now?: Date }): Promise<{ orderId: string; url: string }> {
  const now = input.now ?? new Date();
  const holdUntil = new Date(now.getTime() + HOLD_WHILE_PAYING_MINUTES * 6e4);
  const { order, hold, oldExpiry, title, email, quantity } = await db().$transaction(async (tx) => {
    const hold = await liveHold(tx, input.holdId, input.userId, now);
    const event = await tx.event.findUniqueOrThrow({ where: { id: hold.eventId }, select: { title: true, status: true } });
    if (event.status !== "ON_SALE") throw new HoldExpiredError();
    // A checkout the fan backed out of frees the hold for a new attempt.
    await tx.order.updateMany({ where: { holdId: hold.id, status: "CANCELLED" }, data: { holdId: null } });
    const price = await chargeFor(tx, hold, now);
    const order = await tx.order.create({
      data: {
        organisationId: hold.organisationId, eventId: hold.eventId, userId: input.userId, holdId: hold.id, status: "AWAITING_PAYMENT",
        subtotal: price.subtotal, fee: price.fee, discount: price.discount, total: price.total, groupSize: hold.seats.length, promoCodeId: price.promoCodeId,
      },
    });
    await tx.hold.update({ where: { id: hold.id }, data: { expiresAt: holdUntil } });
    await tx.eventSeat.updateMany({ where: { holdId: hold.id, status: "HELD" }, data: { heldUntil: holdUntil } });
    return { order, hold, oldExpiry: hold.expiresAt, title: event.title, email: hold.user.email, quantity: hold.seats.length };
  });

  try {
    const base = appUrl();
    const session = await stripe().checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: order.id,
        customer_email: email,
        expires_at: Math.floor(now.getTime() / 1000) + CHECKOUT_MINUTES * 60,
        line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: order.total, product_data: { name: `${quantity} ticket${quantity === 1 ? "" : "s"}: ${title}` } } }],
        metadata: { orderId: order.id },
        payment_intent_data: { metadata: { orderId: order.id } },
        submit_type: "book",
        success_url: `${base}/checkout/done?order=${order.id}`,
        cancel_url: `${base}/checkout/back?order=${order.id}`,
      },
      { idempotencyKey: `checkout-${order.id}` },
    );
    await db().order.update({ where: { id: order.id }, data: { checkoutSessionId: session.id } });
    return { orderId: order.id, url: session.url! };
  } catch (err) {
    // Put the hold back the way it was so the fan can retry or pay another way.
    await db().$transaction([
      db().order.update({ where: { id: order.id }, data: { status: "CANCELLED", holdId: null } }),
      db().hold.update({ where: { id: hold.id }, data: { expiresAt: oldExpiry } }),
      db().eventSeat.updateMany({ where: { holdId: hold.id, status: "HELD" }, data: { heldUntil: oldExpiry } }),
    ]);
    console.error(`Stripe checkout for order ${order.id} failed:`, (err as Error).message);
    throw new PaymentsUnavailableError();
  }
}

const intentOf = (s: Stripe.Checkout.Session) => (typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent?.id ?? null));

export type FulfilResult = "paid" | "already-paid" | "refund-due" | "ignored";

/**
 * Stripe says the order is paid. Issues the tickets once. If the order was cancelled meanwhile
 * (the event was called off, or the seats were released), no tickets are issued and the payment is
 * refunded to the card straight away.
 */
export async function fulfilOrder(orderId: string, paymentIntentId: string | null, now = new Date()): Promise<FulfilResult> {
  const r = await settleOrder(orderId, paymentIntentId, now);
  if (r === "refund-due") await autoRefund("order", orderId);
  return r;
}

async function settleOrder(orderId: string, paymentIntentId: string | null, now: Date): Promise<FulfilResult> {
  return db().$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ status: string }[]>`SELECT status::text FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    if (!row) return "ignored";
    if (row.status === "PAID" || row.status === "REFUND_DUE" || row.status === "REFUNDED") return row.status === "PAID" ? "already-paid" : "ignored";
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { user: true, hold: { include: { seats: true } } } });
    const seatIds = order.hold?.status === "ACTIVE" ? order.hold.seats.filter((s) => s.status === "HELD").map((s) => s.id) : [];
    if (row.status !== "AWAITING_PAYMENT" || seatIds.length !== order.groupSize) {
      await tx.order.update({ where: { id: orderId }, data: { status: "REFUND_DUE", paymentIntentId } });
      return "refund-due";
    }
    await tx.order.update({ where: { id: orderId }, data: { status: "PAID", paymentIntentId } });
    await issueTickets(tx, order.id, order.organisationId, seatIds, order.user.name, now);
    await tx.hold.update({ where: { id: order.holdId! }, data: { status: "CONVERTED" } });
    return "paid";
  });
}

/** Stripe closed the session unpaid (it expired, or a delayed payment failed): release the seats. */
export async function expireCheckout(orderId: string): Promise<boolean> {
  return db().$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ status: string; holdId: string | null }[]>`
      SELECT status::text, "holdId" FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    if (row?.status !== "AWAITING_PAYMENT") return false;
    await tx.order.update({ where: { id: orderId }, data: { status: "CANCELLED", holdId: null } });
    if (row.holdId) {
      await tx.eventSeat.updateMany({ where: { holdId: row.holdId, status: "HELD" }, data: { status: "AVAILABLE", holdId: null, heldUntil: null } });
      await tx.hold.updateMany({ where: { id: row.holdId, status: "ACTIVE" }, data: { status: "RELEASED" } });
    }
    return true;
  });
}

/**
 * The fan pressed back on Stripe. Their Stripe session is closed so it can't be paid later, the order is
 * closed, and the seats stay theirs for the normal hold time so they can try again.
 */
export async function abandonCheckout(orderId: string, userId: string, now = new Date()): Promise<"reopened" | "paid" | "gone"> {
  const order = await db().order.findFirst({ where: { id: orderId, userId } });
  if (!order) return "gone";
  if (order.status === "PAID") return "paid";
  if (order.status !== "AWAITING_PAYMENT") return "gone";
  if (order.checkoutSessionId) {
    const s = await stripe().checkout.sessions.retrieve(order.checkoutSessionId);
    if (s.payment_status === "paid") return (await fulfilOrder(orderId, intentOf(s))) === "paid" ? "paid" : "gone";
    if (s.status === "open") await stripe().checkout.sessions.expire(order.checkoutSessionId);
  }
  return db().$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ status: string }[]>`SELECT status::text FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    if (row?.status !== "AWAITING_PAYMENT" || !order.holdId) return "gone";
    await tx.order.update({ where: { id: orderId }, data: { status: "CANCELLED", holdId: null } });
    const until = new Date(now.getTime() + HOLD_MINUTES * 6e4);
    await tx.hold.update({ where: { id: order.holdId }, data: { expiresAt: until } });
    await tx.eventSeat.updateMany({ where: { holdId: order.holdId, status: "HELD" }, data: { heldUntil: until } });
    return "reopened";
  });
}

/** Back from Stripe: confirm from the session itself, in case the webhook hasn't arrived yet. */
export async function confirmReturn(orderId: string, userId: string): Promise<"paid" | "pending" | "failed"> {
  const order = await db().order.findFirst({ where: { id: orderId, userId } });
  if (!order) return "failed";
  if (order.status === "PAID") return "paid";
  if (order.status !== "AWAITING_PAYMENT" || !order.checkoutSessionId) return "failed";
  const s = await stripe().checkout.sessions.retrieve(order.checkoutSessionId);
  if (s.payment_status === "paid") {
    const r = await fulfilOrder(orderId, intentOf(s));
    return r === "paid" || r === "already-paid" ? "paid" : "failed";
  }
  return s.status === "expired" ? "failed" : "pending";
}

/**
 * Handles a verified Stripe event. Each event id is recorded first, so a redelivery does nothing.
 * Returns what happened, for logs and tests.
 */
export async function handleStripeEvent(event: Stripe.Event): Promise<string> {
  try {
    await db().stripeEvent.create({ data: { id: event.id, type: event.type } });
  } catch {
    return "duplicate";
  }
  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const s = event.data.object;
        const shareId = s.metadata?.["shareId"];
        if (shareId) return s.payment_status === "paid" ? `share-${(await fulfilShare(shareId, intentOf(s))).result}` : "not-paid-yet";
        const orderId = s.metadata?.["orderId"] ?? s.client_reference_id;
        if (!orderId || s.payment_status !== "paid") return "not-paid-yet";
        return await fulfilOrder(orderId, intentOf(s));
      }
      case "checkout.session.expired":
      case "checkout.session.async_payment_failed": {
        const s = event.data.object;
        if (s.metadata?.["shareId"]) return "ignored"; // the share stays pending; its link opens a new Stripe page
        const orderId = s.metadata?.["orderId"] ?? s.client_reference_id;
        return orderId && (await expireCheckout(orderId)) ? "closed" : "ignored";
      }
      default:
        return "ignored";
    }
  } catch (err) {
    // Let Stripe retry: forget the event so the redelivery is handled.
    await db().stripeEvent.delete({ where: { id: event.id } }).catch(() => {});
    throw err;
  }
}

/** Verifies the Stripe-Signature header against the raw body. Throws if it doesn't match. */
export function verifyStripeEvent(rawBody: string, signature: string | null): Stripe.Event {
  const secret = process.env["STRIPE_WEBHOOK_SECRET"];
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET isn't set");
  if (!signature) throw new Error("Missing Stripe-Signature header");
  return stripe().webhooks.constructEvent(rawBody, signature, secret);
}
