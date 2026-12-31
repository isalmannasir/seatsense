import { beforeAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { deliverOutbox } from "./notify";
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
    const { split } = await checkoutSplit({ holdId: hold.id, userId: fanId, friends: [{ name: "Hamza Ali", phone: "(212) 555-0142" }, { name: "Mehak Raza" }] });
    const shares = await db().paymentShare.findMany({ where: { splitId: split.id }, orderBy: { position: "asc" } });
    expect(shares.map((s) => [s.name, s.status, s.amount])).toEqual([["Zara Ahmed", "PAID", 4500], ["Hamza Ali", "PENDING", 4500], ["Mehak Raza", "PENDING", 4500]]);

    // No SMS provider: nothing is queued, and the booker gets an sms: link to send from their own phone.
    const manual = await nudgeShare(shares[1]!.id, fanId, "http://localhost:3000");
    expect(manual.queued).toBe(false);
    expect(manual.sms).toMatch(/^sms:\+12125550142\?&body=/);
    expect(decodeURIComponent(manual.sms)).toContain(`/pay/${shares[1]!.token}`);

    Object.assign(process.env, { TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "t", TWILIO_MESSAGING_SERVICE_SID: "MG1" });
    expect((await nudgeShare(shares[1]!.id, fanId, "http://localhost:3000")).queued).toBe(true);
    expect((await nudgeShare(shares[1]!.id, fanId, "http://localhost:3000")).queued).toBe(false); // one a minute
    const sent: [string, string][] = [];
    expect(await deliverOutbox(20, { send: async (to, body) => void sent.push([to, body]) })).toEqual({ sent: 1, failed: 0 });
    expect(sent[0]![0]).toBe("+12125550142");
    expect(sent[0]![1]).toContain(`Pay your $45 share`);
    expect(await db().outbox.count({ where: { status: "SENT" } })).toBe(1);
    for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_MESSAGING_SERVICE_SID"]) delete process.env[k];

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
    const owner = await db().paymentShare.findFirstOrThrow({ where: { splitId: split.id, isOwner: true } });
    expect(owner.status).toBe("REFUND_DUE");
  });
});

describe("organiser dashboard", () => {
  it("only shows an event to its own organisers", async () => {
    expect(await salesDashboard(eventId, ["someone-else"])).toBeNull();
    const d = (await salesDashboard(eventId, [orgId]))!;
    expect(d.capacity).toBe(200);
    expect(d.sold).toBeGreaterThan(50);
    expect(d.byTier.map((t) => t.name)).toEqual(["VIP", "Gold"]);
    expect(d.topSearches[0]).toEqual({ query: "seats together for 6 under $30", count: 41 });
    expect(d.cumulative.at(-1)).toBe(d.sold - 0); // every sold seat came from a paid order
    expect(d.suggestion?.tier).toBe("Gold");
  });
});
