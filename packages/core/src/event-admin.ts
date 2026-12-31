import { db } from "./db";
import { CATEGORIES } from "./search";
import { parseLocal } from "./time";
import { COVERS } from "./venue-shape";
import { InvalidInputError } from "./venues";

function fail(message: string): never {
  throw new InvalidInputError(message);
}

/** Everything the edit screen needs, or null if the event isn't the organiser's. */
export async function eventForEdit(eventId: string, organisationIds: string[]) {
  const event = await db().event.findFirst({
    where: { id: eventId, organisationId: { in: organisationIds } },
    include: { venue: true, tiers: { orderBy: { position: "asc" } } },
  });
  if (!event) return null;
  const sold = await db().eventSeat.count({ where: { eventId, status: "SOLD" } });
  const paidOrders = await db().order.count({ where: { eventId, status: { in: ["PAID", "AWAITING_SHARES"] } } });
  return { event, sold, paidOrders };
}

export type EventEdit = {
  title: string;
  category: string;
  description: string;
  tags: string[];
  date: string; // "2027-01-16", launch city's time zone
  time: string; // "20:00"
  doorsMinutesBefore: number;
  gate: string;
  cover: string;
  /** New name and price (cents) per existing price block. Sold tickets keep the price the fan paid. */
  tiers: { id: string; name: string; price: number }[];
};

/** The changes that matter to people who already hold tickets. */
export type FanFacingChange = "time" | "gate" | "title";

/**
 * Saves an organiser's edits. The seat layout and which rows sit in which block don't change here,
 * so tickets already sold stay valid. Returns the changes fans with tickets should hear about.
 */
export async function updateEvent(organisationId: string, eventId: string, input: EventEdit, now = new Date()) {
  const event = await db().event.findFirst({ where: { id: eventId, organisationId }, include: { tiers: true } });
  if (!event) fail("That event isn't yours.");
  if (event.status === "CANCELLED") fail("This event is cancelled and can't be edited.");
  if (event.startsAt.getTime() <= now.getTime()) fail("This event has already started.");

  const title = input.title.trim();
  if (title.length < 3 || title.length > 100) fail("Give the event a title (3 to 100 characters).");
  if (!(CATEGORIES as readonly string[]).includes(input.category)) fail("Pick a category.");
  if (!(COVERS as readonly string[]).includes(input.cover)) fail("Pick a cover.");
  const startsAt = parseLocal(input.date, input.time) ?? fail("Enter a valid date and start time.");
  if (startsAt.getTime() <= now.getTime()) fail("The event must start in the future.");
  const doors = Math.round(input.doorsMinutesBefore);
  if (!(doors >= 0 && doors <= 360)) fail("Doors must open 0 to 6 hours before the start.");
  const gate = input.gate.trim().slice(0, 20) || "Main";

  const byId = new Map(event.tiers.map((t) => [t.id, t]));
  if (input.tiers.length !== event.tiers.length || input.tiers.some((t) => !byId.has(t.id))) fail("Price blocks don't match this event. Reload and try again.");
  const tiers = input.tiers.map((t) => ({ ...t, name: t.name.trim() }));
  for (const t of tiers) {
    if (!t.name || t.name.length > 30) fail("Every price block needs a name.");
    if (!Number.isInteger(t.price) || t.price < 0 || t.price > 10_000_00) fail(`${t.name}: price must be between $0 and $10,000.`);
  }
  const tags = [...new Set(input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 8).map((t) => t.slice(0, 30));

  const changes: FanFacingChange[] = [];
  if (startsAt.getTime() !== event.startsAt.getTime()) changes.push("time");
  if (gate !== event.gate) changes.push("gate");
  if (title !== event.title) changes.push("title");

  await db().$transaction(async (tx) => {
    await tx.event.update({
      where: { id: eventId },
      data: { title, category: input.category, description: input.description.trim().slice(0, 1000), tags, startsAt, doorsAt: new Date(startsAt.getTime() - doors * 6e4), gate, cover: input.cover },
    });
    for (const t of tiers) {
      const old = byId.get(t.id)!;
      if (old.name !== t.name || old.price !== t.price) await tx.priceTier.update({ where: { id: t.id }, data: { name: t.name, price: t.price } });
    }
  });
  return { changes };
}

/**
 * Cancels an event: sales stop, open holds are released, paid orders become "refund due",
 * and part-paid splits are cancelled with their paid shares marked for refund.
 * Tickets stop working at the gate because their order is no longer PAID.
 */
export async function cancelEvent(organisationId: string, eventId: string, reason: string, now = new Date()) {
  const why = reason.trim().slice(0, 300);
  if (why.length < 3) fail("Tell fans why the event is cancelled.");
  return db().$transaction(async (tx) => {
    // Lock the event row so two cancels (or a cancel and an edit) can't interleave.
    const rows = await tx.$queryRaw<{ id: string; status: string }[]>`
      SELECT id, status::text FROM "Event" WHERE id = ${eventId} AND "organisationId" = ${organisationId} FOR UPDATE`;
    const ev = rows[0];
    if (!ev) fail("That event isn't yours.");
    if (ev.status === "CANCELLED") fail("This event is already cancelled.");

    await tx.event.update({ where: { id: eventId }, data: { status: "CANCELLED", cancelledAt: now, cancelReason: why } });
    const holds = await tx.hold.findMany({ where: { eventId, status: "ACTIVE" }, select: { id: true } });
    if (holds.length) {
      const ids = holds.map((h) => h.id);
      await tx.eventSeat.updateMany({ where: { holdId: { in: ids }, status: "HELD" }, data: { status: "AVAILABLE", holdId: null, heldUntil: null } });
      await tx.hold.updateMany({ where: { id: { in: ids } }, data: { status: "RELEASED" } });
    }
    const refunds = await tx.order.updateMany({ where: { eventId, status: "PAID" }, data: { status: "REFUND_DUE" } });
    // Fans still on the card page: their seats are gone, and a payment that lands later is marked for refund.
    await tx.order.updateMany({ where: { eventId, status: "AWAITING_PAYMENT" }, data: { status: "CANCELLED" } });
    const splits = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Order" WHERE "eventId" = ${eventId} AND status = 'AWAITING_SHARES' FOR UPDATE`;
    if (splits.length) {
      const ids = splits.map((o) => o.id);
      await tx.paymentShare.updateMany({ where: { split: { orderId: { in: ids } }, status: "PAID" }, data: { status: "REFUND_DUE" } });
      await tx.order.updateMany({ where: { id: { in: ids } }, data: { status: "CANCELLED" } });
    }
    return { refundOrders: refunds.count, cancelledSplits: splits.length };
  });
}

/** People who hold tickets for an event, for change and cancellation notices. */
export async function ticketHolders(eventId: string) {
  const orders = await db().order.findMany({
    where: { eventId, status: { in: ["PAID", "REFUND_DUE", "AWAITING_SHARES"] } },
    select: { id: true, total: true, status: true, user: { select: { email: true, name: true } } },
  });
  return orders.map((o) => ({ orderId: o.id, total: o.total, status: o.status, email: o.user.email, name: o.user.name }));
}
