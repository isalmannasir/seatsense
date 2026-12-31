import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { checkoutSplit, expireSplit, payShare } from "./orders";
import { handleStripeEvent, verifyStripeEvent } from "./payments";
import { holdSeats, pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";
import { confirmShareReturn, startShareCheckout } from "./share-payments";
import { StripeStandIn } from "./testing/stripe-stand-in";

const stand = new StripeStandIn({ webhookSecret: "whsec_unit" });
let eventId: string;
let fanId: string;

beforeAll(async () => {
  await stand.start();
  Object.assign(process.env, { STRIPE_SECRET_KEY: "sk_test_unit", STRIPE_API_URL: stand.base, STRIPE_WEBHOOK_SECRET: "whsec_unit", PUBLIC_BASE_URL: "https://seats.test" });
  const s = await seedDemo();
  eventId = s.events[1]!.id;
  fanId = s.fan.id;
});

afterAll(async () => {
  for (const k of ["STRIPE_SECRET_KEY", "STRIPE_API_URL", "STRIPE_WEBHOOK_SECRET", "PUBLIC_BASE_URL"]) delete process.env[k];
  await stand.stop();
});

const split3 = async () => {
  const h = await holdSeats({ userId: fanId, eventId, eventSeatIds: pickBest(await seatMap(eventId), 3)!.seatIds });
  const { order, split } = await checkoutSplit({ holdId: h.id, userId: fanId, friends: [{ name: "Omar" }, { name: "Ali" }], ownerPaysByCard: true });
  const shares = await db().paymentShare.findMany({ where: { splitId: split.id }, orderBy: { position: "asc" } });
  return { order, split, shares };
};
const deliver = async (type: string, object: unknown) => {
  const { payload, header } = stand.signedEvent(type, object);
  return handleStripeEvent(verifyStripeEvent(payload, header));
};

describe("splitting the bill by card", () => {
  it("everyone pays their own share on Stripe, and the last payment issues the tickets", async () => {
    const { order, shares } = await split3();
    expect(shares.map((s) => s.status)).toEqual(["PENDING", "PENDING", "PENDING"]); // the booker pays by card too
    await expect(payShare(shares[1]!.token)).rejects.toThrow("pay on Stripe");

    const first = await startShareCheckout(shares[0]!.token);
    expect("url" in first && first.url).toBeTruthy();
    expect((await startShareCheckout(shares[0]!.token)) as { url: string }).toEqual(first); // the open page is reused
    const s0 = stand.sessions.get((await db().paymentShare.findUniqueOrThrow({ where: { id: shares[0]!.id } })).checkoutSessionId!)!;
    expect(s0).toMatchObject({ amount_total: shares[0]!.amount, customer_email: "zara@seatsense.demo", success_url: `https://seats.test/pay/${shares[0]!.token}/done` });

    // Webhook for the first, return page for the second (before its webhook), webhook for the last.
    expect(await deliver("checkout.session.completed", await stand.pay(s0.id, { webhook: false }))).toBe("share-paid");
    await startShareCheckout(shares[1]!.token);
    await stand.pay((await db().paymentShare.findUniqueOrThrow({ where: { id: shares[1]!.id } })).checkoutSessionId!, { webhook: false });
    expect((await confirmShareReturn(shares[1]!.token))?.result).toBe("paid");
    await startShareCheckout(shares[2]!.token);
    const last = await stand.pay((await db().paymentShare.findUniqueOrThrow({ where: { id: shares[2]!.id } })).checkoutSessionId!, { webhook: false });
    expect(await deliver("checkout.session.completed", last)).toBe("share-complete");

    const done = await db().order.findUniqueOrThrow({ where: { id: order.id }, include: { tickets: true } });
    expect(done.status).toBe("PAID");
    expect(done.tickets).toHaveLength(3);
    expect(await startShareCheckout(shares[2]!.token)).toEqual({ paid: true });
  });

  it("when the split runs out, open Stripe pages close and card payments go straight back", async () => {
    const { split, shares } = await split3();
    await startShareCheckout(shares[0]!.token);
    const paid = await stand.pay((await db().paymentShare.findUniqueOrThrow({ where: { id: shares[0]!.id } })).checkoutSessionId!, { webhook: false });
    await deliver("checkout.session.completed", paid);
    await startShareCheckout(shares[1]!.token);
    const openId = (await db().paymentShare.findUniqueOrThrow({ where: { id: shares[1]!.id } })).checkoutSessionId!;

    expect(await expireSplit(split.id, new Date(Date.now() + 16 * 6e4))).toBe(true);
    expect(stand.sessions.get(openId)!.status).toBe("expired");
    expect(stand.refunds.find((r) => r.payment_intent === paid.payment_intent)).toMatchObject({ metadata: { shareId: shares[0]!.id } });
    const after = await db().paymentShare.findMany({ where: { splitId: split.id }, orderBy: { position: "asc" } });
    expect(after.map((s) => s.status)).toEqual(["REFUNDED", "PENDING", "PENDING"]);
    await expect(startShareCheckout(shares[2]!.token)).rejects.toThrow("ran out");
  });

  it("a share paid after the split fell through is refunded, not counted", async () => {
    const { split, shares } = await split3();
    await startShareCheckout(shares[0]!.token);
    const sid = (await db().paymentShare.findUniqueOrThrow({ where: { id: shares[0]!.id } })).checkoutSessionId!;
    await db().splitPayment.update({ where: { id: split.id }, data: { expiresAt: new Date(Date.now() - 1000) } }); // ran out, not yet swept
    expect(await deliver("checkout.session.completed", await stand.pay(sid, { webhook: false }))).toBe("share-refunded");
    expect((await db().paymentShare.findUniqueOrThrow({ where: { id: shares[0]!.id } })).status).toBe("REFUNDED");
  });
});
