import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { cancelEvent } from "./event-admin";
import { checkoutFull, checkoutSplit } from "./orders";
import { refund, RefundFailedError, refundAll, refundsDue } from "./refunds";
import { holdSeats, pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";
import { StripeStandIn } from "./testing/stripe-stand-in";
import { myTickets } from "./tickets";

const stand = new StripeStandIn();
let orgId: string;
let fanId: string;
let eventId: string;

beforeAll(async () => {
  await stand.start();
  const s = await seedDemo();
  orgId = s.org.id;
  fanId = s.fan.id;
  eventId = s.events[2]!.id;
});

afterAll(async () => {
  for (const k of ["STRIPE_SECRET_KEY", "STRIPE_API_URL"]) delete process.env[k];
  await stand.stop();
});

const hold = async (n: number) => holdSeats({ userId: fanId, eventId, eventSeatIds: pickBest(await seatMap(eventId), n)!.seatIds });

describe("refunds after an organiser cancels", () => {
  it("lists what's owed, refunds card payments through Stripe once, and closes test-mode ones", async () => {
    // A test-mode order, a card order, and a split with two paid shares.
    const testMode = await checkoutFull({ holdId: (await hold(2)).id, userId: fanId });
    const card = await checkoutFull({ holdId: (await hold(1)).id, userId: fanId });
    await db().order.update({ where: { id: card.id }, data: { paymentIntentId: "pi_card_1" } });
    const { split } = await checkoutSplit({ holdId: (await hold(2)).id, userId: fanId, friends: [{ name: "Omar" }] });
    await db().paymentShare.updateMany({ where: { splitId: split.id }, data: { status: "PAID", paymentIntentId: "pi_share_1" } });

    await cancelEvent(orgId, eventId, "Venue flooded.");
    const due = await refundsDue(eventId, [orgId]);
    expect(due.find((d) => d.id === card.id)).toMatchObject({ kind: "order", byCard: true, email: "zara@seatsense.demo" });
    expect(due.filter((d) => d.kind === "share").map((d) => d.name)).toEqual(expect.arrayContaining(["Omar (split with Zara Ahmed)"]));
    expect(await refundsDue(eventId, ["someone-else"])).toEqual([]);

    // Card refunds need Stripe: without it, nothing is marked refunded.
    await expect(refund("order", card.id, [orgId])).rejects.toBeInstanceOf(RefundFailedError);
    Object.assign(process.env, { STRIPE_SECRET_KEY: "sk_test_unit", STRIPE_API_URL: stand.base });

    // Stripe unreachable leaves the three card payments owed; the test-mode ones still close.
    process.env["STRIPE_API_URL"] = "http://127.0.0.1:9";
    const first = await refundAll(eventId, [orgId]);
    expect(first).toEqual({ refunded: due.length - 3, failed: 3 });
    process.env["STRIPE_API_URL"] = stand.base;
    const second = await refundAll(eventId, [orgId]);
    expect(second).toEqual({ refunded: 3, failed: 0 });
    expect(await refundsDue(eventId, [orgId])).toEqual([]);

    expect(stand.refunds.map((r) => r.payment_intent).sort()).toEqual(["pi_card_1", "pi_share_1", "pi_share_1"]);
    expect(stand.refunds.find((r) => r.payment_intent === "pi_card_1")).toMatchObject({ metadata: { orderId: card.id } });
    expect(await refund("order", card.id, [orgId])).toBe(false); // already done
    const mine = await myTickets(fanId);
    expect(mine.find((o) => o.orderId === testMode.id)).toMatchObject({ status: "REFUNDED" });
    expect((await db().order.findUniqueOrThrow({ where: { id: card.id } })).refundedAt).toBeInstanceOf(Date);
  }, 30_000);
});
