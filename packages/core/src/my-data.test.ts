import { beforeAll, describe, expect, it } from "vitest";
import { signIn, signUpAndSignIn, viewerFromToken } from "./auth";
import { db } from "./db";
import { cancelEvent } from "./event-admin";
import { closeAccount, closeBlocker, exportMyData } from "./my-data";
import { checkoutFull, checkoutSplit } from "./orders";
import { refundAll } from "./refunds";
import { holdSeats, pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";

let orgId: string;
let events: { id: string }[];
const PW = "a long password 1";

beforeAll(async () => {
  const s = await seedDemo();
  orgId = s.org.id;
  events = s.events;
});

const newFan = async (email: string) => {
  const token = await signUpAndSignIn({ email, name: "Maya Lee", phone: "+12125550188", password: PW });
  return { token, userId: (await viewerFromToken(token))!.userId };
};
const buy = async (userId: string, eventId: string, n = 1) => holdSeats({ userId, eventId, eventSeatIds: pickBest(await seatMap(eventId), n)!.seatIds });

describe("your data", () => {
  it("downloads everything held about you, without secrets", async () => {
    const { userId } = await newFan("maya.export@example.com");
    const order = await checkoutFull({ holdId: (await buy(userId, events[0]!.id, 2)).id, userId });
    const data = await exportMyData(userId);
    expect(data.profile).toMatchObject({ name: "Maya Lee", email: "maya.export@example.com", phone: "+12125550188" });
    expect(data.orders).toEqual([expect.objectContaining({ id: order.id, status: "PAID", totalCents: order.total })]);
    expect(data.orders[0]!.seats).toHaveLength(2);
    const text = JSON.stringify(data);
    expect(text).not.toMatch(/passwordHash|tokenHash|"code"/);
  });

  it("won't close an account with tickets or refunds still to come, or the wrong password", async () => {
    const { userId } = await newFan("maya.blocked@example.com");
    await checkoutFull({ holdId: (await buy(userId, events[1]!.id)).id, userId });
    expect(await closeBlocker(userId)).toMatch(/upcoming event/);
    await expect(closeAccount(userId, "wrong password here")).rejects.toThrow("password isn't right");
    await expect(closeAccount(userId, PW)).rejects.toThrow(/upcoming event/);
    const demoOrganiser = await db().membership.findFirstOrThrow({ where: { organisationId: orgId, role: "ADMIN" } });
    expect(await closeBlocker(demoOrganiser.userId)).toMatch(/only admin/);
  });

  it("closes an account: signs out, removes name, email and phones, keeps the sale for the organiser", async () => {
    const { token, userId } = await newFan("maya.close@example.com");
    const e = events[3]!.id;
    const paid = await checkoutFull({ holdId: (await buy(userId, e)).id, userId });
    const { split } = await checkoutSplit({ holdId: (await buy(userId, e, 2)).id, userId, friends: [{ name: "Omar Khan", phone: "+12125550199" }] });
    const held = await buy(userId, events[0]!.id);
    await cancelEvent(orgId, e, "Rain.");
    expect(await closeBlocker(userId)).toMatch(/refund/);
    await refundAll(e, [orgId]);
    await db().order.update({ where: { id: split.orderId }, data: { status: "CANCELLED" } }); // split expired earlier
    expect(await closeBlocker(userId)).toBeNull();

    await closeAccount(userId, PW);
    expect(await viewerFromToken(token)).toBeNull();
    expect(await signIn("maya.close@example.com", PW)).toBeNull();
    const u = await db().user.findUniqueOrThrow({ where: { id: userId } });
    expect(u).toMatchObject({ name: "Closed account", phone: null });
    expect(u.email).not.toContain("maya");
    const kept = await db().order.findUniqueOrThrow({ where: { id: paid.id }, include: { tickets: true } });
    expect(kept).toMatchObject({ status: "REFUNDED", total: paid.total });
    expect(kept.tickets[0]!.holderName).toBe("Closed account");
    expect((await db().paymentShare.findMany({ where: { splitId: split.id } })).every((s) => !s.phone && !s.name.includes("Omar"))).toBe(true);
    expect((await db().hold.findUniqueOrThrow({ where: { id: held.id } })).status).toBe("RELEASED");
    // The email is free to sign up again.
    expect((await newFan("maya.close@example.com")).userId).not.toBe(userId);
  });
});
