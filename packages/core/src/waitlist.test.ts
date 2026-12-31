import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signUp } from "./auth";
import { db } from "./db";
import { holdSeats, releaseHold } from "./seats";
import { seedDemo } from "./seed";
import { joinWaitlist, leaveWaitlist, notifyWaitlist, waitlistCount, waitlistEntry } from "./waitlist";
import { createServer, type Server } from "node:http";

let eventId: string;
let fanId: string;
let mails: { to: string; subject: string }[] = [];
let server: Server;

beforeAll(async () => {
  server = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c)).on("end", () => {
      const m = JSON.parse(b);
      mails.push({ to: m.to[0], subject: m.subject });
      res.writeHead(200, { "content-type": "application/json" }).end('{"id":"m"}');
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  Object.assign(process.env, { RESEND_API_KEY: "re_test", EMAIL_DOMAIN: "mail.test", RESEND_API_URL: `http://127.0.0.1:${(server.address() as { port: number }).port}` });
  const s = await seedDemo();
  eventId = s.events[1]!.id;
  fanId = s.fan.id;
});
afterAll(() => {
  for (const k of ["RESEND_API_KEY", "EMAIL_DOMAIN", "RESEND_API_URL"]) delete process.env[k];
  server.close();
});

describe("sold-out waitlist", () => {
  it("emails waiting fans whose group fits, in the order they joined, once", async () => {
    // Sell out, then one fan holds the last two seats.
    const seats = await db().eventSeat.findMany({ where: { eventId }, select: { id: true }, take: 2, orderBy: { id: "asc" } });
    await db().eventSeat.updateMany({ where: { eventId }, data: { status: "SOLD", holdId: null, heldUntil: null } });
    await db().eventSeat.updateMany({ where: { id: { in: seats.map((s) => s.id) } }, data: { status: "AVAILABLE" } });
    const last = await holdSeats({ userId: fanId, eventId, eventSeatIds: seats.map((s) => s.id) });

    const a = await signUp({ email: "wait.a@example.com", name: "Ava", password: "a long password 1" });
    const b = await signUp({ email: "wait.b@example.com", name: "Ben", password: "a long password 1" });
    const c = await signUp({ email: "wait.c@example.com", name: "Cy", password: "a long password 1" });
    await joinWaitlist(eventId, a.id, 3); // too big to fit
    await joinWaitlist(eventId, b.id, 1);
    await joinWaitlist(eventId, c.id, 2);
    await expect(joinWaitlist(eventId, c.id, 11)).rejects.toThrow("1 to 10");
    expect(await waitlistCount(eventId)).toBe(3);
    expect(await notifyWaitlist(eventId)).toBe(0); // nothing free yet

    await releaseHold(last.id, fanId);
    mails = [];
    // Two seats free: Ben (1) is told; Cy (2) no longer fits after Ben's share. Ava (3) never fits.
    expect(await notifyWaitlist(eventId)).toBe(1);
    expect(mails).toEqual([{ to: "wait.b@example.com", subject: expect.stringContaining("Seats are back") }]);
    // If the seats are still free next time, the next person in line is told. Nobody is told twice.
    expect(await notifyWaitlist(eventId)).toBe(1);
    expect(mails.map((m) => m.to)).toEqual(["wait.b@example.com", "wait.c@example.com"]);
    expect(await notifyWaitlist(eventId)).toBe(0);
    expect((await waitlistEntry(eventId, b.id))!.notifiedAt).toBeInstanceOf(Date);

    await leaveWaitlist(eventId, a.id);
    expect(await waitlistEntry(eventId, a.id)).toBeNull();
  });
});
