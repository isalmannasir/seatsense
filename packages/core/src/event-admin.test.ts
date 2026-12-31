import { beforeAll, describe, expect, it } from "vitest";
import { checkIn } from "./checkin";
import { db } from "./db";
import { cancelEvent, eventForEdit, ticketHolders, updateEvent, type EventEdit } from "./event-admin";
import { listEvents } from "./events";
import { checkoutFull, checkoutSplit, HoldExpiredError, payShare } from "./orders";
import { EventNotOnSaleError, holdSeats, pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";
import { myTickets } from "./tickets";
import { InvalidInputError } from "./venues";

let orgId: string;
let eventId: string;
let fanId: string;
let otherOrg: string;

const edit = async (over: Partial<EventEdit> = {}): Promise<EventEdit> => {
  const e = (await eventForEdit(eventId, [orgId]))!.event;
  return {
    title: e.title, category: e.category, description: e.description, tags: e.tags, date: "2027-06-20", time: "19:30",
    doorsMinutesBefore: 60, gate: e.gate, cover: e.cover, tiers: e.tiers.map((t) => ({ id: t.id, name: t.name, price: t.price })), ...over,
  };
};

beforeAll(async () => {
  const s = await seedDemo();
  orgId = s.org.id;
  eventId = s.events[0]!.id;
  fanId = s.fan.id;
  otherOrg = (await db().organisation.create({ data: { name: "Someone else" } })).id;
});

describe("organisers edit events", () => {
  it("saves new details and prices, keeps what fans paid, and reports changes fans must hear about", async () => {
    const hold = await holdSeats({ userId: fanId, eventId, eventSeatIds: pickBest(await seatMap(eventId), 2)!.seatIds });
    const order = await checkoutFull({ holdId: hold.id, userId: fanId });

    const before = (await eventForEdit(eventId, [orgId]))!;
    expect(before.sold).toBeGreaterThan(0);
    const input = await edit({ gate: "7", tiers: before.event.tiers.map((t) => ({ id: t.id, name: t.name, price: t.price + 500 })) });
    const res = await updateEvent(orgId, eventId, input);
    expect(res.changes.sort()).toEqual(["gate", "time"]);

    const after = (await eventForEdit(eventId, [orgId]))!.event;
    expect(after.gate).toBe("7");
    expect(after.startsAt.toISOString()).toBe("2027-06-20T23:30:00.000Z"); // 7:30 PM EDT
    expect(after.doorsAt.toISOString()).toBe("2027-06-20T22:30:00.000Z");
    expect(after.tiers[0]!.price).toBe(before.event.tiers[0]!.price + 500);
    expect((await db().order.findUniqueOrThrow({ where: { id: order.id } })).total).toBe(order.total);

    // Saving the same thing again changes nothing fans need to know.
    expect((await updateEvent(orgId, eventId, await edit({ gate: "7" }))).changes).toEqual([]);
  });

  it("refuses other organisers, past dates and mismatched price blocks", async () => {
    const bad = async (p: Promise<unknown>) => ((await p.catch((e) => e)) as Error);
    let err = await bad(updateEvent(otherOrg, eventId, await edit()));
    expect(err).toBeInstanceOf(InvalidInputError);
    expect(err.message).toBe("That event isn't yours.");
    expect((await bad(updateEvent(orgId, eventId, await edit({ date: "2020-01-01" })))).message).toBe("The event must start in the future.");
    err = await bad(updateEvent(orgId, eventId, await edit({ tiers: [{ id: "nope", name: "X", price: 100 }] })));
    expect(err.message).toBe("Price blocks don't match this event. Reload and try again.");
    expect(await eventForEdit(eventId, [otherOrg])).toBeNull();
  });
});

describe("organisers cancel events", () => {
  it("stops sales, releases holds, marks paid orders for refund and cancels part-paid splits", async () => {
    const map = await seatMap(eventId);
    const paid = await checkoutFull({ holdId: (await holdSeats({ userId: fanId, eventId, eventSeatIds: pickBest(map, 2)!.seatIds })).id, userId: fanId });
    const ticket = await db().ticket.findFirstOrThrow({ where: { orderId: paid.id } });

    const splitHold = await holdSeats({ userId: fanId, eventId, eventSeatIds: pickBest(await seatMap(eventId), 2)!.seatIds });
    const split = await checkoutSplit({ holdId: splitHold.id, userId: fanId, friends: [{ name: "Ali" }] });
    const shares = await db().paymentShare.findMany({ where: { split: { orderId: split.order.id } }, orderBy: { position: "asc" } });
    await payShare(shares[0]!.token);

    const other = await db().user.findFirstOrThrow({ where: { id: { not: fanId }, memberships: { none: {} } } });
    const openHold = await holdSeats({ userId: other.id, eventId, eventSeatIds: pickBest(await seatMap(eventId), 1)!.seatIds });

    await expect(cancelEvent(orgId, eventId, "no")).rejects.toThrow("Tell fans why the event is cancelled.");
    await expect(cancelEvent(otherOrg, eventId, "Storm warning")).rejects.toThrow("That event isn't yours.");
    const res = await cancelEvent(orgId, eventId, "Storm warning for the whole city.");
    expect(res.cancelledSplits).toBe(1);
    expect(res.refundOrders).toBeGreaterThanOrEqual(2); // this test's order and the edit test's order

    const ev = await db().event.findUniqueOrThrow({ where: { id: eventId } });
    expect(ev).toMatchObject({ status: "CANCELLED", cancelReason: "Storm warning for the whole city." });
    expect((await db().order.findUniqueOrThrow({ where: { id: paid.id } })).status).toBe("REFUND_DUE");
    expect((await db().order.findUniqueOrThrow({ where: { id: split.order.id } })).status).toBe("CANCELLED");
    expect((await db().paymentShare.findUniqueOrThrow({ where: { id: shares[0]!.id } })).status).toBe("REFUND_DUE");
    expect((await db().paymentShare.findUniqueOrThrow({ where: { id: shares[1]!.id } })).status).toBe("PENDING");
    expect((await db().hold.findUniqueOrThrow({ where: { id: openHold.id } })).status).toBe("RELEASED");
    expect(await db().eventSeat.count({ where: { eventId, status: "HELD" } })).toBe(0);

    // Nothing more can be sold or paid, and tickets stop working at the gate.
    expect((await listEvents()).some((e) => e.id === eventId)).toBe(false);
    await expect(holdSeats({ userId: other.id, eventId, eventSeatIds: pickBest(await seatMap(eventId), 1)?.seatIds ?? ["x"] })).rejects.toBeInstanceOf(EventNotOnSaleError);
    await expect(payShare(shares[1]!.token)).rejects.toBeInstanceOf(HoldExpiredError);
    expect(await checkIn({ scanned: ticket.code, organisationIds: [orgId] })).toMatchObject({ ok: false, reason: "cancelled" });

    // Fans still see the order, marked for refund; organisers can't edit or cancel twice.
    const mine = (await myTickets(fanId)).find((t) => t.orderId === paid.id)!;
    expect(mine.status).toBe("REFUND_DUE");
    expect((await ticketHolders(eventId)).find((h) => h.orderId === paid.id)).toMatchObject({ email: "zara@seatsense.demo", status: "REFUND_DUE" });
    await expect(updateEvent(orgId, eventId, await edit())).rejects.toThrow("This event is cancelled and can't be edited.");
    await expect(cancelEvent(orgId, eventId, "Again please")).rejects.toThrow("This event is already cancelled.");
  });
});
