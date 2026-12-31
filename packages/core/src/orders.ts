import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { chargeFor, priceWithPromo } from "./promos";
import { autoRemindersOn } from "./notify";
import { fmtMoney } from "./time";
import { e164, smsLink } from "./phone";

export const SPLIT_MINUTES = 15;

function signingKey(): string {
  const k = process.env["TICKET_SIGNING_SECRET"];
  if (k) return k;
  if (process.env["NODE_ENV"] === "production" && process.env["VERCEL"]) throw new Error("TICKET_SIGNING_SECRET is not set");
  return "dev-only-ticket-secret";
}

/** What the QR code holds: ticket code plus an HMAC, so a gate can reject made-up codes offline. */
export function qrPayload(code: string): string {
  const sig = createHmac("sha256", signingKey()).update(code).digest("base64url").slice(0, 16);
  return `SS1.${code}.${sig}`;
}

export function verifyQrPayload(payload: string): string | null {
  const [v, code, sig] = payload.split(".");
  if (v !== "SS1" || !code || !sig) return null;
  const expected = qrPayload(code).split(".")[2]!;
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b) ? code : null;
}

export const newCode = () => randomBytes(10).toString("base64url").replace(/[-_]/g, "x").toUpperCase();

/** Test-mode payments record money that never moved, so they're refused once card payments are on. */
function assertTestMode() {
  if (process.env["STRIPE_SECRET_KEY"]) throw new Error("Card payments are on: pay on Stripe instead");
}

export class HoldExpiredError extends Error {
  constructor() {
    super("Your hold ran out and the seats were released. Pick seats again.");
  }
}

export type Tx = Parameters<Parameters<ReturnType<typeof db>["$transaction"]>[0]>[0];

export async function liveHold(tx: Tx, holdId: string, userId: string, now: Date) {
  const hold = await tx.hold.findFirst({
    where: { id: holdId, userId, status: "ACTIVE" },
    include: { seats: { include: { tier: true, seat: true } }, user: true },
  });
  if (!hold || hold.expiresAt <= now || hold.seats.length === 0) throw new HoldExpiredError();
  // Lock the seat rows so the hold can't be overwritten between this check and the update.
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "EventSeat" WHERE "holdId" = ${holdId} AND status = 'HELD' AND "heldUntil" > ${now} FOR UPDATE`;
  if (locked.length !== hold.seats.length) throw new HoldExpiredError();
  return hold;
}

export async function issueTickets(tx: Tx, orderId: string, organisationId: string, seatIds: string[], holderName: string, now: Date) {
  await tx.eventSeat.updateMany({ where: { id: { in: seatIds } }, data: { status: "SOLD", soldAt: now, heldUntil: null } });
  await tx.ticket.createMany({ data: seatIds.map((id) => ({ organisationId, orderId, eventSeatId: id, holderName, code: newCode() })) });
}

/**
 * Pay for the whole group now. Payments run through the sandbox gateway until a real one is connected,
 * so this records a paid order directly.
 */
export async function checkoutFull(input: { holdId: string; userId: string; now?: Date }) {
  assertTestMode();
  const now = input.now ?? new Date();
  return db().$transaction(async (tx) => {
    const hold = await liveHold(tx, input.holdId, input.userId, now);
    const { subtotal, fee, discount, total, promoCodeId } = await chargeFor(tx, hold, now);
    const order = await tx.order.create({
      data: {
        organisationId: hold.organisationId, eventId: hold.eventId, userId: input.userId, holdId: hold.id,
        status: "PAID", groupSize: hold.seats.length, subtotal, fee, discount, total, promoCodeId,
      },
    });
    await issueTickets(tx, order.id, hold.organisationId, hold.seats.map((s) => s.id), hold.user.name, now);
    await tx.hold.update({ where: { id: hold.id }, data: { status: "CONVERTED" } });
    return order;
  });
}

/**
 * Split the bill (spec F4): one share per seat at face value. The fan pays their own share now;
 * the seats stay held for SPLIT_MINUTES while friends pay from their links.
 */
export async function checkoutSplit(input: { holdId: string; userId: string; friends: { name: string; phone?: string }[]; ownerPaysByCard?: boolean; now?: Date }) {
  const now = input.now ?? new Date();
  const expiresAt = new Date(now.getTime() + SPLIT_MINUTES * 6e4);
  return db().$transaction(async (tx) => {
    const hold = await liveHold(tx, input.holdId, input.userId, now);
    const seats = [...hold.seats].sort((a, b) => a.seat.rowIndex - b.seat.rowIndex || a.seat.number - b.seat.number);
    if (input.friends.length !== seats.length - 1) throw new Error(`Add ${seats.length - 1} friend${seats.length === 2 ? "" : "s"} to split with`);
    const subtotal = seats.reduce((a, s) => a + s.tier.price, 0);
    const order = await tx.order.create({
      data: {
        organisationId: hold.organisationId, eventId: hold.eventId, userId: input.userId, holdId: hold.id,
        status: "AWAITING_SHARES", groupSize: seats.length, subtotal, fee: 0, discount: 0, total: subtotal,
      },
    });
    await tx.eventSeat.updateMany({ where: { holdId: hold.id }, data: { heldUntil: expiresAt } });
    await tx.hold.update({ where: { id: hold.id }, data: { expiresAt } });
    const split = await tx.splitPayment.create({ data: { organisationId: hold.organisationId, orderId: order.id, expiresAt } });
    const people = [{ name: hold.user.name, phone: hold.user.phone ?? undefined }, ...input.friends];
    await tx.paymentShare.createMany({
      data: seats.map((s, i) => ({
        organisationId: hold.organisationId,
        splitId: split.id,
        name: people[i]!.name.trim().slice(0, 60) || `Friend ${i}`,
        phone: people[i]!.phone?.trim() || null,
        seatLabel: `${s.seat.row}${s.seat.number}`,
        amount: s.tier.price,
        token: randomBytes(16).toString("base64url"),
        isOwner: i === 0,
        // In test mode the booker's share counts as paid; with card payments they pay it on Stripe like everyone else.
        status: i === 0 && !input.ownerPaysByCard ? "PAID" : "PENDING",
        paidAt: i === 0 && !input.ownerPaysByCard ? now : null,
        position: i,
      })),
    });
    return { order, split };
  });
}

/** A friend pays their share from the link. When the last share lands, tickets are issued. */
export async function payShare(token: string, now = new Date()) {
  assertTestMode();
  return db().$transaction(async (tx) => {
    const share = await tx.paymentShare.findUnique({ where: { token }, include: { split: { include: { order: { include: { hold: { include: { seats: true } }, user: true } } } } } });
    if (!share) throw new Error("This payment link is not valid");
    const { split } = share;
    if (share.status === "PAID") return { share, complete: split.order.status === "PAID", orderId: split.orderId, justCompleted: false };
    if (split.expiresAt <= now || split.order.status !== "AWAITING_SHARES") throw new HoldExpiredError();
    await tx.$queryRaw`SELECT id FROM "SplitPayment" WHERE id = ${split.id} FOR UPDATE`;
    // Lock the order too, so an event cancelled at this moment can't take money for released seats.
    const [locked] = await tx.$queryRaw<{ status: string }[]>`SELECT status::text FROM "Order" WHERE id = ${split.orderId} FOR UPDATE`;
    if (locked?.status !== "AWAITING_SHARES") throw new HoldExpiredError();
    const r = await markSharePaid(tx, share.id, now);
    return { share, ...r, justCompleted: r.complete };
  });
}

/**
 * Marks a share paid and, if it was the last one, issues the tickets. The caller has locked the split
 * and order rows and checked the split is still awaiting shares.
 */
export async function markSharePaid(tx: Tx, shareId: string, now: Date, paymentIntentId: string | null = null) {
  const share = await tx.paymentShare.update({
    where: { id: shareId },
    data: { status: "PAID", paidAt: now, ...(paymentIntentId ? { paymentIntentId } : {}) },
    include: { split: { include: { order: { include: { hold: { include: { seats: true } }, user: true } } } } },
  });
  const order = share.split.order;
  const pending = await tx.paymentShare.count({ where: { splitId: share.splitId, status: "PENDING" } });
  if (pending > 0) return { complete: false, orderId: order.id };
  await tx.order.update({ where: { id: order.id }, data: { status: "PAID" } });
  await issueTickets(tx, order.id, order.organisationId, order.hold!.seats.map((s) => s.id), order.user.name, now);
  await tx.hold.update({ where: { id: order.holdId! }, data: { status: "CONVERTED" } });
  return { complete: true, orderId: order.id };
}

/** Releases seats of a split that ran out of time. Paid shares become REFUND_DUE. */
export async function expireSplit(splitId: string, now = new Date()): Promise<boolean> {
  const expired = await releaseSplit(splitId, now);
  if (expired) {
    // Card payments for a split that fell through go straight back; test-mode ones wait for the organiser.
    const { closeSplitPayments } = await import("./share-payments");
    await closeSplitPayments(splitId);
  }
  return expired;
}

async function releaseSplit(splitId: string, now: Date): Promise<boolean> {
  return db().$transaction(async (tx) => {
    const split = await tx.splitPayment.findUnique({ where: { id: splitId }, include: { order: true } });
    if (!split || split.expiresAt > now || split.order.status !== "AWAITING_SHARES") return false;
    await tx.order.update({ where: { id: split.orderId }, data: { status: "CANCELLED" } });
    // The seats go back on sale, so anyone who already paid (the booker included) is owed their money back.
    await tx.paymentShare.updateMany({ where: { splitId, status: "PAID" }, data: { status: "REFUND_DUE" } });
    if (split.order.holdId) {
      await tx.eventSeat.updateMany({ where: { holdId: split.order.holdId, status: "HELD" }, data: { status: "AVAILABLE", holdId: null, heldUntil: null } });
      await tx.hold.update({ where: { id: split.order.holdId }, data: { status: "RELEASED" } });
    }
    return true;
  });
}

/**
 * A reminder for an unpaid share. Always returns an sms: link the booker can send from their own
 * phone. When an SMS provider is connected (see notify.ts) it also queues an automatic text;
 * `queued` says whether it did, so the UI never claims a send that didn't happen.
 */
export async function nudgeShare(shareId: string, userId: string, baseUrl: string, now = new Date()) {
  const share = await db().paymentShare.findUniqueOrThrow({ where: { id: shareId }, include: { split: { include: { order: { include: { event: true, user: true } } } } } });
  if (share.split.order.userId !== userId) throw new Error("Only the person who booked can send reminders");
  const { order } = share.split;
  const cc = process.env["APP_PHONE_COUNTRY"];
  const mins = Math.max(0, Math.ceil((share.split.expiresAt.getTime() - now.getTime()) / 6e4));
  const text = `${order.user.name} is holding seat ${share.seatLabel} for you at ${order.event.title}. Pay your ${fmtMoney(share.amount)} share in the next ${mins} min: ${baseUrl}/pay/${share.token}`;
  const sms = smsLink(share.phone, text, cc);
  if (share.status !== "PENDING") return { sms, queued: false };
  const recent = share.nudgedAt && now.getTime() - share.nudgedAt.getTime() < 60_000; // at most one automatic text a minute
  if (!autoRemindersOn() || !e164(share.phone, cc) || recent) return { sms, queued: false };
  await db().outbox.create({ data: { organisationId: order.organisationId, channel: "sms", to: share.phone ?? "", body: `${text} Reply STOP to opt out.` } });
  await db().paymentShare.update({ where: { id: shareId }, data: { nudgedAt: now } });
  return { sms, queued: true };
}

/** What the checkout page shows for a hold. Null if it isn't the viewer's live hold. */
export async function holdSummary(holdId: string, userId: string, now = new Date()) {
  const hold = await db().hold.findFirst({
    where: { id: holdId, userId },
    include: { event: { include: { venue: true } }, seats: { include: { seat: true, tier: true } }, order: { include: { split: true } }, promoCode: true },
  });
  if (!hold) return null;
  const seats = [...hold.seats].sort((a, b) => a.seat.rowIndex - b.seat.rowIndex || a.seat.number - b.seat.number);
  return {
    id: hold.id,
    status: hold.status,
    live: hold.status === "ACTIVE" && hold.expiresAt > now && !hold.order,
    expiresAt: hold.expiresAt,
    event: hold.event,
    seats: seats.map((s) => ({ id: s.id, label: `${s.seat.row}${s.seat.number}`, row: s.seat.row, number: s.seat.number, tier: s.tier.name, price: s.tier.price })),
    price: priceWithPromo(seats.map((s) => s.tier.price), hold.promoCode?.active ? hold.promoCode : null),
    promoCode: hold.promoCode?.code ?? null,
    orderId: hold.order?.id ?? null,
    splitId: hold.order?.split?.id ?? null,
  };
}

/** The split page: shares, who has paid, and time left. */
export async function splitView(splitId: string, now = new Date()) {
  await expireSplit(splitId, now);
  const split = await db().splitPayment.findUnique({
    where: { id: splitId },
    include: {
      shares: { orderBy: { position: "asc" } },
      order: { include: { event: { include: { venue: true } }, hold: { include: { seats: { include: { seat: true, tier: true } } } } } },
    },
  });
  if (!split) return null;
  const seats = [...(split.order.hold?.seats ?? [])].sort((a, b) => a.seat.number - b.seat.number);
  const collected = split.shares.filter((s) => s.status === "PAID").reduce((a, s) => a + s.amount, 0);
  return { split, order: split.order, event: split.order.event, seats, collected, total: split.order.total };
}

export async function shareByToken(token: string) {
  return db().paymentShare.findUnique({
    where: { token },
    include: { split: { include: { order: { include: { event: { include: { venue: true } }, user: true } } } } },
  });
}
