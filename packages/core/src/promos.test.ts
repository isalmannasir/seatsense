import { beforeAll, describe, expect, it } from "vitest";
import { signUp } from "./auth";
import { db } from "./db";
import { checkoutFull } from "./orders";
import { applyPromo, createPromo, priceWithPromo, PromoEndedError, promosFor, setPromoActive } from "./promos";
import { holdSeats, pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";
import { priceFor } from "./seatlogic";

let orgId: string;
let fanId: string;
let eventId: string;

beforeAll(async () => {
  const s = await seedDemo();
  orgId = s.org.id;
  fanId = s.fan.id;
  eventId = s.events[0]!.id;
});
const hold = async (userId: string, n: number) => holdSeats({ userId, eventId, eventSeatIds: pickBest(await seatMap(eventId), n)!.seatIds });

describe("promo codes", () => {
  it("the bigger of the code and the group discount applies", () => {
    const four = [2000, 2000, 2000, 2000];
    const group = priceFor(four);
    expect(priceWithPromo(four, { id: "p", percentOff: 1, amountOff: null })).toEqual({ ...group, promoOff: 0 });
    const big = priceWithPromo(four, { id: "p", percentOff: 25, amountOff: null });
    expect(big).toMatchObject({ discount: 2000, promoOff: 2000, total: group.subtotal + group.fee - 2000 });
    expect(priceWithPromo([1000], { id: "p", percentOff: null, amountOff: 5000 }).discount).toBe(1000); // never below the ticket price
  });

  it("organisers make valid codes for their own events", async () => {
    await expect(createPromo("other-org", eventId, { code: "X10", percentOff: 10 })).rejects.toThrow("isn't yours");
    await expect(createPromo(orgId, eventId, { code: "a", percentOff: 10 })).rejects.toThrow("3 to 20");
    await expect(createPromo(orgId, eventId, { code: "BOTH", percentOff: 10, amountOff: 100 })).rejects.toThrow("not both");
    await expect(createPromo(orgId, eventId, { code: "BIG", percentOff: 120 })).rejects.toThrow("between 1 and 100");
    await createPromo(orgId, eventId, { code: " early bird ", percentOff: 50, maxUses: 1 });
    await expect(createPromo(orgId, eventId, { code: "EARLYBIRD", amountOff: 500 })).rejects.toThrow("already has");
  });

  it("a fan applies a code, pays less, and the last use can only be taken once", async () => {
    const h = await hold(fanId, 1);
    await expect(applyPromo(h.id, fanId, "NOPE")).rejects.toThrow("doesn't work");
    const price = await applyPromo(h.id, fanId, "earlybird");
    expect(price.promoOff).toBe(Math.round(price.subtotal / 2));
    const order = await checkoutFull({ holdId: h.id, userId: fanId });
    expect(order).toMatchObject({ discount: price.discount, total: price.total, promoCodeId: expect.any(String) });
    expect((await promosFor(eventId, [orgId]))[0]).toMatchObject({ code: "EARLYBIRD", used: 1 });

    const other = await signUp({ email: "promo2@example.com", name: "Second Fan", password: "a long password 1" });
    await expect(applyPromo((await hold(other.id, 1)).id, other.id, "EARLYBIRD")).rejects.toThrow("used up");
  });

  it("a code turned off after it was applied stops the payment and says so", async () => {
    const p = await createPromo(orgId, eventId, { code: "FLASH", amountOff: 500 });
    const h = await hold(fanId, 1);
    await applyPromo(h.id, fanId, "FLASH");
    await setPromoActive(orgId, p.id, false);
    await expect(checkoutFull({ holdId: h.id, userId: fanId })).rejects.toBeInstanceOf(PromoEndedError);
    expect(await db().order.count({ where: { holdId: h.id } })).toBe(0);
    await expect(applyPromo(h.id, fanId, "FLASH")).rejects.toThrow("ended");
  });
});
