/**
 * Splitting the bill by card (SS-17c). Each person in a split pays their own share on a Stripe Checkout
 * page, the booker included. The split still has its normal time limit; Stripe sessions can't close
 * sooner than 30 minutes, so a share paid after the split ran out is refunded straight away, and open
 * share sessions are closed when the split expires.
 */
import { db } from "./db";
import { appUrl } from "./email";
import { HoldExpiredError, markSharePaid } from "./orders";
import { CHECKOUT_MINUTES, PaymentsUnavailableError, stripe } from "./payments";
import { autoRefund } from "./refunds";

/** Returns the Stripe page for this share, reusing an open one. "paid" if Stripe already took it. */
export async function startShareCheckout(token: string, now = new Date()): Promise<{ url: string } | { paid: true }> {
  const share = await db().paymentShare.findUnique({ where: { token }, include: { split: { include: { order: { include: { event: true, user: true } } } } } });
  if (!share) throw new Error("This payment link is not valid");
  if (share.status === "PAID") return { paid: true };
  const { split } = share;
  if (share.status !== "PENDING" || split.expiresAt <= now || split.order.status !== "AWAITING_SHARES") throw new HoldExpiredError();
  try {
    if (share.checkoutSessionId) {
      const s = await stripe().checkout.sessions.retrieve(share.checkoutSessionId);
      if (s.payment_status === "paid") {
        await fulfilShare(share.id, intentOf(s), now);
        return { paid: true };
      }
      if (s.status === "open" && s.url) return { url: s.url };
    }
    const base = appUrl();
    const session = await stripe().checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: share.id,
        ...(share.isOwner ? { customer_email: split.order.user.email } : {}),
        expires_at: Math.floor(now.getTime() / 1000) + CHECKOUT_MINUTES * 60,
        line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: share.amount, product_data: { name: `Seat ${share.seatLabel}: ${split.order.event.title}` } } }],
        metadata: { shareId: share.id },
        payment_intent_data: { metadata: { shareId: share.id, orderId: split.orderId } },
        submit_type: "pay",
        success_url: `${base}/pay/${token}/done`,
        cancel_url: `${base}/pay/${token}`,
      },
      { idempotencyKey: `share-${share.id}-${now.getTime()}` },
    );
    await db().paymentShare.update({ where: { id: share.id }, data: { checkoutSessionId: session.id } });
    return { url: session.url! };
  } catch (err) {
    if (err instanceof HoldExpiredError) throw err;
    console.error(`Stripe checkout for share ${share.id} failed:`, (err as Error).message);
    throw new PaymentsUnavailableError();
  }
}

export type ShareResult = "paid" | "complete" | "already-paid" | "refunded" | "ignored";

/** Stripe says a share is paid. Counts it once; if the split already fell through, refunds it. */
export async function fulfilShare(shareId: string, paymentIntentId: string | null, now = new Date()): Promise<{ result: ShareResult; orderId?: string }> {
  const r = await db().$transaction(async (tx) => {
    const share = await tx.paymentShare.findUnique({ where: { id: shareId }, include: { split: true } });
    if (!share) return { result: "ignored" as const };
    await tx.$queryRaw`SELECT id FROM "SplitPayment" WHERE id = ${share.splitId} FOR UPDATE`;
    const [order] = await tx.$queryRaw<{ status: string }[]>`SELECT status::text FROM "Order" WHERE id = ${share.split.orderId} FOR UPDATE`;
    const [row] = await tx.$queryRaw<{ status: string }[]>`SELECT status::text FROM "PaymentShare" WHERE id = ${shareId} FOR UPDATE`;
    if (row?.status !== "PENDING") return { result: row?.status === "PAID" ? ("already-paid" as const) : ("ignored" as const) };
    if (order?.status !== "AWAITING_SHARES" || share.split.expiresAt <= now) {
      await tx.paymentShare.update({ where: { id: shareId }, data: { status: "REFUND_DUE", paidAt: now, paymentIntentId } });
      return { result: "refunded" as const };
    }
    const done = await markSharePaid(tx, shareId, now, paymentIntentId);
    return { result: done.complete ? ("complete" as const) : ("paid" as const), orderId: done.orderId };
  });
  if (r.result === "refunded") await autoRefund("share", shareId);
  return r;
}

/** Back from Stripe on a share: confirm from the session in case the webhook hasn't arrived yet. */
export async function confirmShareReturn(token: string, now = new Date()) {
  const share = await db().paymentShare.findUnique({ where: { token }, include: { split: true } });
  if (!share) return null;
  if (share.status === "PENDING" && share.checkoutSessionId) {
    const s = await stripe().checkout.sessions.retrieve(share.checkoutSessionId);
    if (s.payment_status === "paid") {
      const r = await fulfilShare(share.id, intentOf(s), now);
      return { share, ...r };
    }
  }
  return { share, result: share.status === "PAID" ? ("already-paid" as const) : ("ignored" as const) };
}

/** A split fell through: close its open Stripe pages and refund card payments already made. */
export async function closeSplitPayments(splitId: string) {
  if (!process.env["STRIPE_SECRET_KEY"]) return;
  const shares = await db().paymentShare.findMany({ where: { splitId, checkoutSessionId: { not: null } } });
  for (const s of shares) {
    if (s.status === "PENDING") {
      try {
        const session = await stripe().checkout.sessions.retrieve(s.checkoutSessionId!);
        if (session.status === "open") await stripe().checkout.sessions.expire(s.checkoutSessionId!);
        else if (session.payment_status === "paid") await fulfilShare(s.id, intentOf(session)); // paid just now: refunded
      } catch (err) {
        console.error(`Closing Stripe page for share ${s.id} failed:`, (err as Error).message);
      }
    } else if (s.status === "REFUND_DUE" && s.paymentIntentId) {
      await autoRefund("share", s.id);
    }
  }
}

const intentOf = (s: { payment_intent: string | { id: string } | null }) => (typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent?.id ?? null));
