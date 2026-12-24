import { db } from "./db";
import { verifyQrPayload } from "./orders";
import { fmtClock } from "./time";

export type CheckInResult =
  | { ok: true; seat: string; holder: string; event: string }
  | { ok: false; reason: "invalid" | "wrong-event" | "already-scanned" | "cancelled"; detail: string };

/**
 * Gate check-in. Accepts the QR payload (or a bare ticket code typed by staff), checks the signature,
 * that the ticket belongs to one of the staff member's organisations, and lets each ticket in once.
 */
export async function checkIn(input: { scanned: string; organisationIds: string[]; eventId?: string; now?: Date }): Promise<CheckInResult> {
  const now = input.now ?? new Date();
  const raw = input.scanned.trim();
  const code = raw.startsWith("SS1.") ? verifyQrPayload(raw) : /^[A-Z0-9]{8,20}$/.test(raw.toUpperCase()) ? raw.toUpperCase() : null;
  if (!code) return { ok: false, reason: "invalid", detail: "This code isn't a SeatSense ticket." };
  const t = await db().ticket.findUnique({
    where: { code },
    include: { order: { include: { event: true } }, eventSeat: { include: { seat: { include: { section: true } } } } },
  });
  if (!t || !input.organisationIds.includes(t.organisationId)) return { ok: false, reason: "invalid", detail: "No ticket with this code." };
  const event = t.order.event;
  if (input.eventId && event.id !== input.eventId) return { ok: false, reason: "wrong-event", detail: `This ticket is for ${event.title}.` };
  if (t.order.status !== "PAID") return { ok: false, reason: "cancelled", detail: "This ticket isn't paid." };
  const seat = `${t.eventSeat.seat.section.name} · Row ${t.eventSeat.seat.row} · Seat ${t.eventSeat.seat.number}`;
  // Only the first scan wins, even if two gates scan a copied code at the same moment.
  const won = await db().ticket.updateMany({ where: { id: t.id, scannedAt: null }, data: { scannedAt: now } });
  if (won.count === 0) {
    const again = await db().ticket.findUniqueOrThrow({ where: { id: t.id } });
    return { ok: false, reason: "already-scanned", detail: `Already scanned at ${fmtClock(again.scannedAt!)} (${seat}).` };
  }
  return { ok: true, seat, holder: t.holderName, event: event.title };
}
