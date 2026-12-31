import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { cancelEvent } from "./event-admin";
import { HoldExpiredError } from "./orders";
import { abandonCheckout, confirmReturn, handleStripeEvent, PaymentsUnavailableError, startCardCheckout, verifyStripeEvent } from "./payments";
import { holdSeats, pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";
import { StripeStandIn } from "./testing/stripe-stand-in";

const stand = new StripeStandIn({ webhookSecret: "whsec_unit" });
let eventId: string;
let fanId: string;
let orgId: string;
const NOW = () => new Date();

beforeAll(async () => {
  await stand.start();
  Object.assign(process.env, { STRIPE_SECRET_KEY: "sk_test_unit", STRIPE_API_URL: stand.base, STRIPE_WEBHOOK_SECRET: "whsec_unit", PUBLIC_BASE_URL: "https://seats.test" });
  const s = await seedDemo();
  eventId = s.events[0]!.id;
  fanId = s.fan.id;
  orgId = s.org.id;
});

afterAll(async () => {
  for (const k of ["STRIPE_SECRET_KEY", "STRIPE_API_URL", "STRIPE_WEBHOOK_SECRET", "PUBLIC_BASE_URL"]) delete process.env[k];
  await stand.stop();
});

const hold = async (n: number) => holdSeats({ userId: fanId, eventId, eventSeatIds: pickBest(await seatMap(eventId), n)!.seatIds });
const deliver = async (type: string, object: unknown, eventId?: string) => {
  const { payload, header } = stand.signedEvent(type, object, eventId);
  return handleStripeEvent(verifyStripeEvent(payload, header));
};

describe("card checkout through Stripe", () => {
  it("sends the fan to Stripe with the right total, keeps seats held, and issues tickets on the webhook", async () => {
    const h = await hold(4);
    const { orderId, url } = await startCardCheckout({ holdId: h.id, userId: fanId });
    const order = await db().order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order).toMatchObject({ status: "AWAITING_PAYMENT", total: 17820 });
    const session = stand.sessions.get(order.checkoutSessionId!)!;
    expect(url).toBe(session.url);
    expect(session).toMatchObject({ amount_total: 17820, customer_email: "zara@seatsense.demo", success_url: `https://seats.test/checkout/done?order=${orderId}` });
    // Seats stay held past Stripe's 30-minute minimum.
    const held = await db().eventSeat.findMany({ where: { holdId: h.id } });
    expect(held.every((s) => s.heldUntil!.getTime() > Date.now() + 31 * 6e4)).toBe(true);

    const paid = await stand.pay(session.id, { webhook: false });
    const evtId = `evt_test_${Date.now()}`;
    expect(await deliver("checkout.session.completed", paid, evtId)).toBe("paid");
    expect(await deliver("checkout.session.completed", paid, evtId)).toBe("duplicate");
    const after = await db().order.findUniqueOrThrow({ where: { id: orderId }, include: { tickets: true } });
    expect(after.status).toBe("PAID");
    expect(after.paymentIntentId).toBe(paid.payment_intent);
    expect(after.tickets).toHaveLength(4);
    expect(await confirmReturn(orderId, fanId)).toBe("paid");
  });

  it("confirms on return even before the webhook arrives, and the late webhook changes nothing", async () => {
    const h = await hold(2);
    const { orderId } = await startCardCheckout({ holdId: h.id, userId: fanId });
    const sid = (await db().order.findUniqueOrThrow({ where: { id: orderId } })).checkoutSessionId!;
    expect(await confirmReturn(orderId, fanId)).toBe("pending");
    const paid = await stand.pay(sid, { webhook: false });
    expect(await confirmReturn(orderId, fanId)).toBe("paid");
    expect(await deliver("checkout.session.completed", paid)).toBe("already-paid");
    expect(await db().ticket.count({ where: { orderId } })).toBe(2);
  });

  it("rejects forged webhooks", async () => {
    const { payload } = stand.signedEvent("checkout.session.completed", {});
    expect(() => verifyStripeEvent(payload, "t=1,v1=deadbeef")).toThrow();
    expect(() => verifyStripeEvent(payload, null)).toThrow("Missing Stripe-Signature header");
  });

  it("lets a fan go back and try again, and releases seats when the session expires", async () => {
    const h = await hold(2);
    const first = await startCardCheckout({ holdId: h.id, userId: fanId });
    expect(await abandonCheckout(first.orderId, fanId)).toBe("reopened");
    const s1 = (await db().order.findUniqueOrThrow({ where: { id: first.orderId } })).checkoutSessionId!;
    expect(stand.sessions.get(s1)!.status).toBe("expired");
    expect((await db().hold.findUniqueOrThrow({ where: { id: h.id } })).status).toBe("ACTIVE");

    const second = await startCardCheckout({ holdId: h.id, userId: fanId });
    const s2 = stand.sessions.get((await db().order.findUniqueOrThrow({ where: { id: second.orderId } })).checkoutSessionId!)!;
    s2.status = "expired";
    expect(await deliver("checkout.session.expired", s2)).toBe("closed");
    expect((await db().order.findUniqueOrThrow({ where: { id: second.orderId } })).status).toBe("CANCELLED");
    expect(await db().eventSeat.count({ where: { holdId: h.id } })).toBe(0);
    await expect(startCardCheckout({ holdId: h.id, userId: fanId })).rejects.toBeInstanceOf(HoldExpiredError);
  });

  it("puts the hold back if Stripe can't be reached", async () => {
    const h = await hold(1);
    const before = (await db().hold.findUniqueOrThrow({ where: { id: h.id } })).expiresAt;
    process.env["STRIPE_API_URL"] = "http://127.0.0.1:9"; // nothing listens there
    try {
      await expect(startCardCheckout({ holdId: h.id, userId: fanId })).rejects.toBeInstanceOf(PaymentsUnavailableError);
    } finally {
      process.env["STRIPE_API_URL"] = stand.base;
    }
    expect((await db().hold.findUniqueOrThrow({ where: { id: h.id } })).expiresAt).toEqual(before);
    expect(await db().order.count({ where: { holdId: h.id } })).toBe(0);
    expect((await startCardCheckout({ holdId: h.id, userId: fanId })).url).toContain("/pay/"); // and it works again
  }, 20_000);

  it("refunds a payment that lands after the event was cancelled, straight back to the card", async () => {
    const h = await hold(2);
    const { orderId } = await startCardCheckout({ holdId: h.id, userId: fanId });
    await cancelEvent(orgId, eventId, "Storm warning.", NOW());
    const paid = await stand.pay((await db().order.findUniqueOrThrow({ where: { id: orderId } })).checkoutSessionId!, { webhook: false });
    expect(await deliver("checkout.session.completed", paid)).toBe("refund-due");
    const o = await db().order.findUniqueOrThrow({ where: { id: orderId } });
    expect(o).toMatchObject({ status: "REFUNDED", paymentIntentId: paid.payment_intent });
    expect(stand.refunds.find((r) => r.payment_intent === paid.payment_intent)).toMatchObject({ metadata: { orderId }, idempotencyKey: `refund-order-${orderId}` });
  });
});
