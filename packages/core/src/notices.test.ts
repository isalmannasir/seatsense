import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { cancelEvent } from "./event-admin";
import { receiptEmail, sendEventNotices, sendReceipt } from "./notices";
import { checkoutFull, checkoutSplit, payShare } from "./orders";
import { holdSeats, pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";

type Mail = { from: string; to: string[]; subject: string; text: string; html: string };
const mails: Mail[] = [];
let server: Server;
let fail = false;
let eventId: string;
let fanId: string;
let orgId: string;

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      if (fail) return void res.writeHead(500).end("down");
      mails.push(JSON.parse(body));
      res.writeHead(200, { "content-type": "application/json" }).end('{"id":"t"}');
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const port = (server.address() as { port: number }).port;
  Object.assign(process.env, { RESEND_API_KEY: "re_test", EMAIL_DOMAIN: "mail.test", RESEND_API_URL: `http://127.0.0.1:${port}`, PUBLIC_BASE_URL: "https://seats.test" });
  const s = await seedDemo();
  eventId = s.events[0]!.id;
  fanId = s.fan.id;
  orgId = s.org.id;
});

afterAll(async () => {
  for (const k of ["RESEND_API_KEY", "EMAIL_DOMAIN", "RESEND_API_URL", "PUBLIC_BASE_URL"]) delete process.env[k];
  await new Promise<void>((ok) => server.close(() => ok()));
});

const buy = async (n: number) => checkoutFull({ holdId: (await holdSeats({ userId: fanId, eventId, eventSeatIds: pickBest(await seatMap(eventId), n)!.seatIds })).id, userId: fanId });

describe("receipts", () => {
  it("emails one receipt per paid order with seats and the price breakdown", async () => {
    const order = await buy(4);
    expect(await sendReceipt(order.id)).toBe(true);
    expect(await sendReceipt(order.id)).toBe(false); // never twice
    const m = mails.filter((x) => x.subject === "Your tickets for Sufi Nights Live");
    expect(m).toHaveLength(1);
    expect(m[0]!.from).toBe("SeatSense <tickets@mail.test>");
    expect(m[0]!.to).toEqual(["zara@seatsense.demo"]);
    expect(m[0]!.text).toContain("Seats: Center · E11, E12, E13, E14 (Gold)");
    expect(m[0]!.text).toContain("Group discount: −$9");
    expect(m[0]!.text).toContain("Total paid: $178.20");
    expect(m[0]!.text).toContain("https://seats.test/tickets");
    expect(m[0]!.html).toContain("Total paid");
  });

  it("lets a failed send be retried, and sends a split's receipt only when the last share is paid", async () => {
    const order = await buy(1);
    fail = true;
    expect(await sendReceipt(order.id)).toBe(false);
    fail = false;
    expect(await sendReceipt(order.id)).toBe(true);

    const hold = await holdSeats({ userId: fanId, eventId, eventSeatIds: pickBest(await seatMap(eventId), 2)!.seatIds });
    const { order: split } = await checkoutSplit({ holdId: hold.id, userId: fanId, friends: [{ name: "Ali" }] });
    const shares = await db().paymentShare.findMany({ where: { split: { orderId: split.id } }, orderBy: { position: "asc" } });
    await payShare(shares[0]!.token);
    expect(await sendReceipt(split.id)).toBe(false); // still waiting for Ali
    const last = await payShare(shares[1]!.token);
    expect(last).toMatchObject({ complete: true, justCompleted: true, orderId: split.id });
    expect(await sendReceipt(split.id)).toBe(true);
  });

  it("formats a receipt without a discount line for one ticket", () => {
    const e = { title: "Show", startsAt: new Date("2027-01-16T01:00:00Z"), doorsAt: new Date("2027-01-16T00:00:00Z"), gate: "2", cancelReason: null, venue: { name: "Hall", city: "New York" } };
    const r = receiptEmail({ id: "cabcdefgh12345678", subtotal: 4500, fee: 180, discount: 0, total: 4680, user: { name: "Zara Ahmed" }, event: e, tickets: [{ eventSeat: { seat: { row: "A", number: 3, section: { name: "Left" } }, tier: { name: "Gold" } } }] });
    expect(r.rows!.map(([k]) => k)).not.toContain("Group discount");
    expect(r.paragraphs[0]).toBe("Hi Zara, your 1 ticket is ready. Show the QR code at the gate.");
    expect(r.note).toBe("Order 12345678. Keep this email as your receipt.");
  });
});

describe("cancellation notices", () => {
  it("emails each paid order once when the event is cancelled", async () => {
    const before = mails.length;
    await cancelEvent(orgId, eventId, "Power cut at the venue.");
    const res = await sendEventNotices(eventId, "cancelled");
    expect(res.connected).toBe(true);
    expect(res.failed).toBe(0);
    const sent = mails.slice(before).filter((m) => m.subject === "Sufi Nights Live is cancelled");
    expect(sent.length).toBe(res.sent);
    expect(sent.some((m) => m.to[0] === "zara@seatsense.demo" && m.text.includes("Their message: \"Power cut at the venue.\""))).toBe(true);
  });
});
