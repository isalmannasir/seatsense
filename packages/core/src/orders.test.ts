import { beforeAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { checkoutFull, checkoutSplit, expireSplit, HoldExpiredError, nudgeShare, payShare, qrPayload, verifyQrPayload } from "./orders";
import { holdSeats, pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";
import { myTickets } from "./tickets";
import { salesDashboard } from "./organiser";

let eventId: string;
let fanId: string;
let orgId: string;

beforeAll(async () => {
  const s = await seedDemo();
  eventId = s.events[0]!.id;
  fanId = s.fan.id;
  orgId = s.org.id;
});

describe("checkout", () => {
  it("turns a hold into a paid order and tickets", async () => {
    const pick = pickBest(await seatMap(eventId), 4, 5000)!;
    const hold = await holdSeats({ userId: fanId, eventId, eventSeatIds: pick.seatIds });
    const order = await checkoutFull({ holdId: hold.id, userId: fanId });
    expect(order).toMatchObject({ status: "PAID", subtotal: 18000, fee: 720, discount: 900, total: 17820 });
    const [t] = (await myTickets(fanId)).filter((x) => x.orderId === order.id);
    expect(t).toMatchObject({ tier: "Gold", row: "E", seats: "11–14", holderName: "Zara Ahmed" });
    expect(t!.event.gate).toBe("3");
    expect(await db().eventSeat.count({ where: { id: { in: pick.seatIds }, status: "SOLD" } })).toBe(4);
    await expect(checkoutFull({ holdId: hold.id, userId: fanId })).rejects.toBeInstanceOf(HoldExpiredError);
  });

  it("refuses an expired hold", async () => {
    const pick = pickBest(await seatMap(eventId), 2)!;
    const hold = await holdSeats({ userId: fanId, eventId, eventSeatIds: pick.seatIds, now: new Date(Date.now() - 11 * 6e4) });
    await expect(checkoutFull({ holdId: hold.id, userId: fanId })).rejects.toBeInstanceOf(HoldExpiredError);
  });

  it("signs QR codes so made-up codes fail", () => {
    const p = qrPayload("ABC123");
    expect(verifyQrPayload(p)).toBe("ABC123");
    expect(verifyQrPayload(p.replace("ABC123", "ABC124"))).toBeNull();
  });
});

describe("split the bill", () => {
  it("holds seats while friends pay, then issues tickets", async () => {
    const pick = pickBest(await seatMap(eventId), 3, 5000)!;
    const hold = await holdSeats({ userId: fanId, eventId, eventSeatIds: pick.seatIds });
    const { split } = await checkoutSplit({ holdId: hold.id, userId: fanId, friends: [{ name: "Hamza Ali", phone: "+92300" }, { name: "Mehak Raza" }] });
    const shares = await db().paymentShare.findMany({ where: { splitId: split.id }, orderBy: { position: "asc" } });
    expect(shares.map((s) => [s.name, s.status, s.amount])).toEqual([["Zara Ahmed", "PAID", 4500], ["Hamza Ali", "PENDING", 4500], ["Mehak Raza", "PENDING", 4500]]);

    await nudgeShare(shares[1]!.id, fanId, "http://localhost:3000");
    const msg = await db().outbox.findFirstOrThrow({ where: { to: "+92300" } });
    expect(msg.body).toContain(`/pay/${shares[1]!.token}`);

    expect((await payShare(shares[1]!.token)).complete).toBe(false);
    expect((await payShare(shares[2]!.token)).complete).toBe(true);
    expect(await db().eventSeat.count({ where: { id: { in: pick.seatIds }, status: "SOLD" } })).toBe(3);
  });

  it("releases seats when time runs out", async () => {
    const pick = pickBest(await seatMap(eventId), 2)!;
    const past = new Date(Date.now() - 20 * 6e4);
    const hold = await holdSeats({ userId: fanId, eventId, eventSeatIds: pick.seatIds, now: past });
    const { split } = await checkoutSplit({ holdId: hold.id, userId: fanId, friends: [{ name: "Sana" }], now: past });
    expect(await expireSplit(split.id)).toBe(true);
    expect(await db().eventSeat.count({ where: { id: { in: pick.seatIds }, status: "AVAILABLE" } })).toBe(2);
    const share = await db().paymentShare.findFirstOrThrow({ where: { splitId: split.id, isOwner: false } });
    await expect(payShare(share.token)).rejects.toBeInstanceOf(HoldExpiredError);
  });
});

describe("organiser dashboard", () => {
  it("only shows an event to its own organisers", async () => {
    expect(await salesDashboard(eventId, ["someone-else"])).toBeNull();
    const d = (await salesDashboard(eventId, [orgId]))!;
    expect(d.capacity).toBe(200);
    expect(d.sold).toBeGreaterThan(50);
    expect(d.byTier.map((t) => t.name)).toEqual(["VIP", "Gold"]);
    expect(d.topSearches[0]).toEqual({ query: "seats together for 6 under 3k", count: 41 });
    expect(d.cumulative.at(-1)).toBe(d.sold - 0); // every sold seat came from a paid order
    expect(d.suggestion?.tier).toBe("Gold");
  });
});
