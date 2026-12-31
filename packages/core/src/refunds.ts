/**
 * Refunds (SS-17b). Money owed back is marked REFUND_DUE on an order (a full payment) or on a share
 * (one friend's part of a split). A refund sends card money back through Stripe when the payment was
 * made by card, and simply closes the record for test-mode payments, where no money moved.
 *
 * Organisers refund one at a time or all at once from the sales page after cancelling an event.
 * Late card payments (after the seats were released) are refunded automatically, since no tickets
 * were issued for them.
 *
 * Docs: https://docs.stripe.com/api/refunds/create
 */
import { db } from "./db";
import { paymentsLive, stripe } from "./payments";

export type RefundKind = "order" | "share";
export interface RefundDue {
  kind: RefundKind;
  id: string;
  name: string;
  email: string | null;
  amount: number;
  byCard: boolean;
}

export class RefundFailedError extends Error {
  constructor() {
    super("Stripe didn't accept that refund just now. Nothing was marked refunded, so try again in a moment.");
  }
}

/** Everything still owed back for an event, oldest first. */
export async function refundsDue(eventId: string, organisationIds: string[]): Promise<RefundDue[]> {
  const [orders, shares] = await Promise.all([
    db().order.findMany({ where: { eventId, organisationId: { in: organisationIds }, status: "REFUND_DUE" }, include: { user: true }, orderBy: { createdAt: "asc" } }),
    db().paymentShare.findMany({
      where: { organisationId: { in: organisationIds }, status: "REFUND_DUE", split: { order: { eventId } } },
      include: { split: { include: { order: { include: { user: true } } } } },
      orderBy: { paidAt: "asc" },
    }),
  ]);
  return [
    ...orders.map((o) => ({ kind: "order" as const, id: o.id, name: o.user.name, email: o.user.email, amount: o.total, byCard: Boolean(o.paymentIntentId) })),
    ...shares.map((s) => ({
      kind: "share" as const,
      id: s.id,
      name: s.isOwner ? s.split.order.user.name : `${s.name} (split with ${s.split.order.user.name})`,
      email: s.isOwner ? s.split.order.user.email : null,
      amount: s.amount,
      byCard: Boolean(s.paymentIntentId),
    })),
  ];
}

/**
 * Refunds one order or share that is REFUND_DUE. Safe to repeat: Stripe's idempotency key makes a second
 * call return the first refund, and the record only moves from REFUND_DUE to REFUNDED once.
 * Returns false when there was nothing to refund (already refunded, or not this organisation's).
 */
export async function refund(kind: RefundKind, id: string, organisationIds: string[] | null, now = new Date()): Promise<boolean> {
  const orgFilter = organisationIds ? { organisationId: { in: organisationIds } } : {};
  const row =
    kind === "order"
      ? await db().order.findFirst({ where: { id, status: "REFUND_DUE", ...orgFilter }, select: { id: true, paymentIntentId: true, total: true } })
      : await db().paymentShare.findFirst({ where: { id, status: "REFUND_DUE", ...orgFilter }, select: { id: true, paymentIntentId: true, amount: true } });
  if (!row) return false;
  if (row.paymentIntentId) {
    if (!paymentsLive()) throw new RefundFailedError();
    try {
      await stripe().refunds.create(
        { payment_intent: row.paymentIntentId, reason: "requested_by_customer", metadata: { [`${kind}Id`]: id } },
        { idempotencyKey: `refund-${kind}-${id}` },
      );
    } catch (err) {
      console.error(`Stripe refund for ${kind} ${id} failed:`, (err as Error).message);
      throw new RefundFailedError();
    }
  }
  const data = { status: "REFUNDED" as const, refundedAt: now };
  const done =
    kind === "order"
      ? await db().order.updateMany({ where: { id, status: "REFUND_DUE" }, data })
      : await db().paymentShare.updateMany({ where: { id, status: "REFUND_DUE" }, data });
  return done.count === 1;
}

/** Refunds everything owed for an event. Keeps going past a failure and reports how many are left. */
export async function refundAll(eventId: string, organisationIds: string[], now = new Date()) {
  const due = await refundsDue(eventId, organisationIds);
  let refunded = 0;
  let failed = 0;
  for (const r of due) {
    try {
      if (await refund(r.kind, r.id, organisationIds, now)) refunded++;
    } catch {
      failed++;
    }
  }
  return { refunded, failed };
}

/** Refunds late card payments straight away (no tickets were issued for them). Errors are logged, not thrown. */
export async function autoRefund(kind: RefundKind, id: string) {
  try {
    await refund(kind, id, null);
  } catch (err) {
    console.error(`Automatic refund for ${kind} ${id} is still due:`, (err as Error).message);
  }
}
