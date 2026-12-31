/**
 * Ticket transfer (SS-20). A fan sends one ticket to a friend's email. When the friend accepts with
 * an account on that email, the ticket moves to them with a new code, so the sender's old QR code
 * stops working. That makes passing a ticket on safe, unlike forwarding a screenshot.
 */
import { randomBytes } from "node:crypto";
import { hashToken } from "./auth";
import { db } from "./db";
import { appUrl, emailConnected, sendEmail } from "./email";
import { newCode } from "./orders";
import { fmtDay } from "./time";
import { InvalidInputError } from "./venues";

const TRANSFER_DAYS = 7;

/** Who holds a ticket now: the person it was transferred to, or else the buyer. */
const holderOf = (t: { holderUserId: string | null; order: { userId: string } }) => t.holderUserId ?? t.order.userId;

async function transferable(ticketId: string, userId: string, now: Date) {
  const t = await db().ticket.findUnique({ where: { id: ticketId }, include: { order: { include: { event: true } }, eventSeat: { include: { seat: true } } } });
  if (!t || holderOf(t) !== userId) throw new InvalidInputError("That ticket isn't yours.");
  if (t.order.status !== "PAID" || t.order.event.status !== "ON_SALE") throw new InvalidInputError("This ticket can't be sent on.");
  if (t.scannedAt) throw new InvalidInputError("This ticket has already been used at the door.");
  if (t.order.event.startsAt <= now) throw new InvalidInputError("This event has already started.");
  return t;
}

export async function offerTransfer(ticketId: string, fromUserId: string, toEmailRaw: string, now = new Date()) {
  const toEmail = toEmailRaw.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(toEmail)) throw new InvalidInputError("Enter your friend's email.");
  const t = await transferable(ticketId, fromUserId, now);
  const from = await db().user.findUniqueOrThrow({ where: { id: fromUserId } });
  if (from.email === toEmail) throw new InvalidInputError("That's your own email.");
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Math.min(now.getTime() + TRANSFER_DAYS * 864e5, t.order.event.startsAt.getTime()));
  await db().$transaction([
    db().ticketTransfer.updateMany({ where: { ticketId, acceptedAt: null, cancelledAt: null }, data: { cancelledAt: now } }),
    db().ticketTransfer.create({ data: { ticketId, fromUserId, toEmail, tokenHash: hashToken(token), expiresAt } }),
  ]);
  const link = `${appUrl()}/transfer/${token}`;
  let emailed = false;
  if (emailConnected()) {
    try {
      await sendEmail(toEmail, `${from.name} sent you a ticket for ${t.order.event.title}`, {
        heading: "You've got a ticket",
        paragraphs: [`${from.name} is sending you their ticket for ${t.order.event.title}, ${fmtDay(t.order.event.startsAt)}.`, "Accept it with a SeatSense account on this email address. The ticket then gets a new code that only you have."],
        rows: [["Seat", `${t.eventSeat.seat.row}${t.eventSeat.seat.number}`]],
        button: { label: "Accept the ticket", url: link },
        note: "If you weren't expecting this, ignore it. The ticket stays with the sender.",
      }, "tickets");
      emailed = true;
    } catch (err) {
      console.error("Transfer email failed:", (err as Error).message);
    }
  }
  return { link, emailed };
}

export async function transferByToken(token: string, now = new Date()) {
  const tr = await db().ticketTransfer.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { ticket: { include: { order: { include: { event: { include: { venue: true } } } }, eventSeat: { include: { seat: true, tier: true } } } } },
  });
  if (!tr || tr.acceptedAt || tr.cancelledAt || tr.expiresAt <= now) return null;
  const from = await db().user.findUnique({ where: { id: tr.fromUserId }, select: { name: true } });
  return { ...tr, fromName: from?.name ?? "A friend" };
}

/** The friend accepts. The ticket moves to them with a new code; the sender's copy stops working. */
export async function acceptTransfer(token: string, userId: string, now = new Date()) {
  const tr = await transferByToken(token, now);
  if (!tr) throw new InvalidInputError("This ticket link has expired, was cancelled, or was already used.");
  const user = await db().user.findUniqueOrThrow({ where: { id: userId } });
  if (user.email !== tr.toEmail) throw new InvalidInputError(`This ticket was sent to ${tr.toEmail}. Sign in with that email to accept it.`);
  return db().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Ticket" WHERE id = ${tr.ticketId} FOR UPDATE`;
    const t = await tx.ticket.findUniqueOrThrow({ where: { id: tr.ticketId }, include: { order: { include: { event: true } } } });
    const ok = holderOf(t) === tr.fromUserId && !t.scannedAt && t.order.status === "PAID" && t.order.event.status === "ON_SALE";
    const { count } = await tx.ticketTransfer.updateMany({ where: { id: tr.id, acceptedAt: null, cancelledAt: null }, data: ok ? { acceptedAt: now } : { cancelledAt: now } });
    if (!ok || !count) throw new InvalidInputError("This ticket can't be sent on any more.");
    return tx.ticket.update({ where: { id: t.id }, data: { holderUserId: userId, holderName: user.name, code: newCode() } });
  });
}

export async function cancelTransfer(transferId: string, fromUserId: string, now = new Date()) {
  await db().ticketTransfer.updateMany({ where: { id: transferId, fromUserId, acceptedAt: null, cancelledAt: null }, data: { cancelledAt: now } });
}

/** Transfers this person has offered that are still waiting, by ticket id. */
export async function pendingTransfers(fromUserId: string, now = new Date()) {
  const rows = await db().ticketTransfer.findMany({ where: { fromUserId, acceptedAt: null, cancelledAt: null, expiresAt: { gt: now } } });
  return new Map(rows.map((r) => [r.ticketId, { id: r.id, toEmail: r.toEmail }]));
}
