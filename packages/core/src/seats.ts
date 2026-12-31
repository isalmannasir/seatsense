import { Prisma } from "../generated/prisma/client";
import { db } from "./db";
import { HOLD_MINUTES, type MapSeat, type SeatMap, type SeatState } from "./seatlogic";

export * from "./seatlogic";

const isLive = (status: string, heldUntil: Date | null, now: Date) =>
  status === "SOLD" || (status === "HELD" && heldUntil !== null && heldUntil > now);

/** The seat map for an event, from the viewer's point of view (their own held seats show as "mine"). */
export async function seatMap(eventId: string, userId?: string, now = new Date()): Promise<SeatMap> {
  const event = await db().event.findUniqueOrThrow({
    where: { id: eventId },
    include: {
      venue: { include: { sections: { orderBy: { position: "asc" } }, exits: true } },
      tiers: { orderBy: { position: "asc" } },
      seats: { include: { seat: { include: { section: true } }, hold: true } },
    },
  });
  const tierPrice = new Map(event.tiers.map((t) => [t.id, t.price]));
  const myHold = userId
    ? await db().hold.findFirst({
        where: { eventId, userId, status: "ACTIVE", expiresAt: { gt: now } },
        include: { seats: { select: { id: true } } },
        orderBy: { createdAt: "desc" },
      })
    : null;

  const seats: MapSeat[] = event.seats
    .map((es) => {
      let state: SeatState = "available";
      if (es.status === "SOLD") state = "sold";
      else if (isLive(es.status, es.heldUntil, now)) state = myHold && es.holdId === myHold.id ? "mine" : "held";
      return {
        id: es.id,
        row: es.seat.row,
        rowIndex: es.seat.rowIndex,
        number: es.seat.number,
        column: es.seat.column,
        sectionPosition: es.seat.section.position,
        tierId: es.tierId,
        price: tierPrice.get(es.tierId) ?? 0,
        state,
      };
    })
    .sort((a, b) => a.rowIndex - b.rowIndex || a.column - b.column);

  const rows = [...new Set(seats.map((s) => s.row))];
  return {
    sections: event.venue.sections.map((s) => ({ position: s.position, name: s.name })),
    rows,
    tiers: event.tiers.map((t) => ({ id: t.id, name: t.name, price: t.price, color: t.color, accessNote: t.accessNote })),
    seats,
    exits: event.venue.exits.map((x) => ({ name: x.name, rowIndex: x.rowIndex, column: x.column, stepFree: x.stepFree })),
    rowDepthM: event.venue.rowDepthM,
    seatWidthM: event.venue.seatWidthM,
    myHold: myHold ? { id: myHold.id, expiresAt: myHold.expiresAt.toISOString(), seatIds: myHold.seats.map((s) => s.id) } : null,
  };
}

export class EventNotOnSaleError extends Error {
  constructor() {
    super("This event is cancelled, so tickets aren't on sale.");
  }
}

export class SeatsTakenError extends Error {
  constructor() {
    super("Some of those seats were just taken. Pick again.");
  }
}

/**
 * Holds seats for a fan, all or none (ADR 0001). Any earlier active hold by the same fan
 * for this event is released first, so changing the pick never strands seats.
 */
export async function holdSeats(input: { userId: string; eventId: string; eventSeatIds: string[]; minutes?: number; now?: Date }) {
  const ids = [...new Set(input.eventSeatIds)];
  if (ids.length < 1 || ids.length > 10) throw new Error("Pick between 1 and 10 seats");
  const now = input.now ?? new Date();
  const expiresAt = new Date(now.getTime() + (input.minutes ?? HOLD_MINUTES) * 6e4);
  const event = await db().event.findUniqueOrThrow({ where: { id: input.eventId }, select: { organisationId: true, status: true, organisation: { select: { approvedAt: true } } } });
  if (event.status !== "ON_SALE" || !event.organisation.approvedAt) throw new EventNotOnSaleError();

  return db().$transaction(async (tx) => {
    const previous = await tx.hold.findMany({ where: { userId: input.userId, eventId: input.eventId, status: "ACTIVE" }, select: { id: true } });
    if (previous.length) {
      const prevIds = previous.map((h) => h.id);
      await tx.eventSeat.updateMany({ where: { holdId: { in: prevIds }, status: "HELD" }, data: { status: "AVAILABLE", holdId: null, heldUntil: null } });
      await tx.hold.updateMany({ where: { id: { in: prevIds } }, data: { status: "RELEASED" } });
    }
    const hold = await tx.hold.create({
      data: { organisationId: event.organisationId, eventId: input.eventId, userId: input.userId, expiresAt },
    });
    // One UPDATE: Postgres re-checks the WHERE on any row a concurrent transaction changed, so only one hold can win a seat.
    const res = await tx.eventSeat.updateMany({
      where: {
        id: { in: ids },
        eventId: input.eventId,
        OR: [{ status: "AVAILABLE" }, { status: "HELD", heldUntil: { lt: now } }],
      },
      data: { status: "HELD", holdId: hold.id, heldUntil: expiresAt },
    });
    if (res.count !== ids.length) throw new SeatsTakenError();
    return hold;
  });
}

export async function releaseHold(holdId: string, userId: string): Promise<void> {
  await db().$transaction(async (tx) => {
    const hold = await tx.hold.findFirst({ where: { id: holdId, userId, status: "ACTIVE" } });
    if (!hold) return;
    await tx.eventSeat.updateMany({ where: { holdId, status: "HELD" }, data: { status: "AVAILABLE", holdId: null, heldUntil: null } });
    await tx.hold.update({ where: { id: holdId }, data: { status: "RELEASED" } });
  });
}

export function isSerializationError(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && (e.code === "P2034" || e.code === "P2002");
}
