/**
 * Your data (SS-18): download everything SeatSense holds about you, or close your account.
 *
 * Closing an account removes the person, not the sale: orders stay as the organiser's sales record
 * (US tax and chargeback rules need them), but the name, email and phone on them are removed and the
 * login stops working. Accounts that still have money or tickets in flight can't be closed yet,
 * because we'd have no way to reach the person about them.
 */
import { randomBytes } from "node:crypto";
import { hashPassword, verifyPassword } from "./auth";
import { db } from "./db";

/** A JSON copy of everything stored about this person. No password hash, session or ticket codes. */
export async function exportMyData(userId: string) {
  const user = await db().user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      memberships: { include: { organisation: true } },
      orders: {
        include: { event: { include: { venue: true } }, tickets: { include: { eventSeat: { include: { seat: true } } } }, split: { include: { shares: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  return {
    exportedAt: new Date().toISOString(),
    profile: { name: user.name, email: user.email, phone: user.phone, createdAt: user.createdAt.toISOString() },
    organisations: user.memberships.map((m) => ({ name: m.organisation.name, role: m.role })),
    orders: user.orders.map((o) => ({
      id: o.id,
      event: o.event.title,
      venue: o.event.venue.name,
      startsAt: o.event.startsAt.toISOString(),
      status: o.status,
      totalCents: o.total,
      createdAt: o.createdAt.toISOString(),
      refundedAt: o.refundedAt?.toISOString() ?? null,
      seats: o.tickets.map((t) => ({ seat: `${t.eventSeat.seat.row}${t.eventSeat.seat.number}`, holderName: t.holderName, scannedAt: t.scannedAt?.toISOString() ?? null })),
      splitWith: o.split?.shares.filter((s) => !s.isOwner).map((s) => ({ name: s.name, phone: s.phone, amountCents: s.amount, status: s.status })) ?? [],
    })),
  };
}

export class CannotCloseAccountError extends Error {}

/** Why this account can't be closed right now, or null if it can. */
export async function closeBlocker(userId: string, now = new Date()): Promise<string | null> {
  const [upcoming, inFlight, owed, soleAdmin] = await Promise.all([
    db().order.count({
      where: { OR: [{ userId }, { tickets: { some: { holderUserId: userId } } }], status: "PAID", event: { startsAt: { gt: now }, status: "ON_SALE" } },
    }),
    db().order.count({ where: { userId, status: { in: ["AWAITING_PAYMENT", "AWAITING_SHARES"] } } }),
    db().order.count({ where: { userId, OR: [{ status: "REFUND_DUE" }, { split: { shares: { some: { status: "REFUND_DUE" } } } }] } }),
    db().membership.findMany({ where: { userId, role: "ADMIN" }, select: { organisationId: true } }).then(async (ms) => {
      for (const m of ms) if ((await db().membership.count({ where: { organisationId: m.organisationId, role: "ADMIN" } })) === 1) return true;
      return false;
    }),
  ]);
  if (upcoming) return "You have tickets for an upcoming event. You can close your account after the event.";
  if (inFlight) return "A payment is still in progress. Try again once it's finished.";
  if (owed) return "You have a refund on its way. You can close your account once it has been paid back.";
  if (soleAdmin) return "You're the only admin of an organiser account. Make someone else an admin first, or email info@nexlsolutions.com.";
  return null;
}

/** Closes the account after checking the password. Signs out everywhere. */
export async function closeAccount(userId: string, password: string, now = new Date()) {
  const user = await db().user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(password, user.passwordHash))) throw new CannotCloseAccountError("That password isn't right.");
  const blocker = await closeBlocker(userId, now);
  if (blocker) throw new CannotCloseAccountError(blocker);
  const unusable = await hashPassword(randomBytes(32).toString("base64url"));
  await db().$transaction(async (tx) => {
    await tx.session.deleteMany({ where: { userId } });
    await tx.passwordReset.deleteMany({ where: { userId } });
    await tx.membership.deleteMany({ where: { userId } });
    // Holds still running are let go so the seats go back on sale.
    const holds = await tx.hold.findMany({ where: { userId, status: "ACTIVE" }, select: { id: true } });
    for (const h of holds) {
      await tx.eventSeat.updateMany({ where: { holdId: h.id, status: "HELD" }, data: { status: "AVAILABLE", holdId: null, heldUntil: null } });
      await tx.hold.update({ where: { id: h.id }, data: { status: "RELEASED" } });
    }
    // Names on past tickets, and friends' names and numbers on past splits, go too.
    await tx.ticket.updateMany({ where: { order: { userId }, holderName: user.name }, data: { holderName: "Closed account" } });
    const splits = await tx.splitPayment.findMany({ where: { order: { userId } }, select: { id: true } });
    for (const s of splits) await tx.$executeRaw`UPDATE "PaymentShare" SET name = 'Friend ' || (position + 1), phone = NULL WHERE "splitId" = ${s.id}`;
    await tx.user.update({ where: { id: userId }, data: { name: "Closed account", email: `closed-${userId}@closed.invalid`, phone: null, passwordHash: unusable } });
  });
}
