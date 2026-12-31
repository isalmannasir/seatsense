import { beforeAll, describe, expect, it } from "vitest";
import { signUp } from "./auth";
import { checkIn } from "./checkin";
import { db } from "./db";
import { checkoutFull } from "./orders";
import { holdSeats, pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";
import { myTickets } from "./tickets";
import { acceptTransfer, cancelTransfer, offerTransfer, pendingTransfers, transferByToken } from "./transfers";

let orgId: string;
let fanId: string;
let eventId: string;
const tokenOf = (link: string) => link.split("/transfer/")[1]!;

beforeAll(async () => {
  const s = await seedDemo();
  orgId = s.org.id;
  fanId = s.fan.id;
  eventId = s.events[0]!.id;
});

const buyTwo = async () => {
  const h = await holdSeats({ userId: fanId, eventId, eventSeatIds: pickBest(await seatMap(eventId), 2)!.seatIds });
  const order = await checkoutFull({ holdId: h.id, userId: fanId });
  return db().ticket.findMany({ where: { orderId: order.id }, orderBy: { id: "asc" } });
};

describe("sending a ticket to a friend", () => {
  it("moves the ticket to the friend's account with a new code; the old code stops working", async () => {
    const [t1, t2] = await buyTwo();
    const friend = await signUp({ email: "noor@example.com", name: "Noor Ali", password: "a long password 1" });
    await expect(offerTransfer(t1!.id, friend.id, "x@example.com")).rejects.toThrow("isn't yours");
    await expect(offerTransfer(t1!.id, fanId, "zara@seatsense.demo")).rejects.toThrow("your own email");

    const { link } = await offerTransfer(t1!.id, fanId, " Noor@Example.com ");
    expect((await pendingTransfers(fanId)).get(t1!.id)?.toEmail).toBe("noor@example.com");
    const other = await signUp({ email: "nope@example.com", name: "Nope", password: "a long password 1" });
    await expect(acceptTransfer(tokenOf(link), other.id)).rejects.toThrow("sent to noor@example.com");

    const moved = await acceptTransfer(tokenOf(link), friend.id);
    expect(moved).toMatchObject({ holderUserId: friend.id, holderName: "Noor Ali" });
    expect(moved.code).not.toBe(t1!.code);
    expect((await checkIn({ scanned: t1!.code, organisationIds: [orgId], eventId })).ok).toBe(false);
    expect((await checkIn({ scanned: moved.code, organisationIds: [orgId], eventId })).ok).toBe(true);

    // Each sees only the tickets they hold.
    const zara = (await myTickets(fanId)).find((o) => o.orderId === t1!.orderId)!;
    expect(zara.tickets.map((t) => t.id)).toEqual([t2!.id]);
    const noor = await myTickets(friend.id);
    expect(noor).toEqual([expect.objectContaining({ orderId: t1!.orderId, received: true, tickets: [expect.objectContaining({ id: t1!.id })] })]);

    await expect(acceptTransfer(tokenOf(link), friend.id)).rejects.toThrow(/already used/);
    await expect(offerTransfer(t1!.id, friend.id, "zara@seatsense.demo")).rejects.toThrow("already been used at the door");
  });

  it("a new offer replaces the old one, the sender can cancel, and used tickets can't be sent", async () => {
    const [t1, t2] = await buyTwo();
    const a = await offerTransfer(t1!.id, fanId, "a@example.com");
    const b = await offerTransfer(t1!.id, fanId, "b@example.com");
    expect(await transferByToken(tokenOf(a.link))).toBeNull();
    await cancelTransfer((await pendingTransfers(fanId)).get(t1!.id)!.id, fanId);
    expect(await transferByToken(tokenOf(b.link))).toBeNull();

    const c = await offerTransfer(t2!.id, fanId, "c@example.com");
    await checkIn({ scanned: t2!.code, organisationIds: [orgId], eventId });
    const cUser = await signUp({ email: "c@example.com", name: "Cee", password: "a long password 1" });
    await expect(acceptTransfer(tokenOf(c.link), cUser.id)).rejects.toThrow("can't be sent on");
    expect((await db().ticket.findUniqueOrThrow({ where: { id: t2!.id } })).holderUserId).toBeNull();
  });
});
