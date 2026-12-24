import { beforeAll, describe, expect, it } from "vitest";
import { checkIn } from "./checkin";
import { db } from "./db";
import { allow } from "./limits";
import { qrPayload } from "./orders";
import { seedDemo } from "./seed";

let orgId: string;
let eventId: string;
let code: string;

beforeAll(async () => {
  const s = await seedDemo();
  orgId = s.org.id;
  eventId = s.events[0]!.id;
  const t = await db().ticket.findFirstOrThrow({ where: { order: { eventId } } });
  code = t.code;
});

describe("gate check-in", () => {
  it("lets a ticket in once, then rejects the copy", async () => {
    const first = await checkIn({ scanned: qrPayload(code), organisationIds: [orgId], eventId });
    expect(first).toMatchObject({ ok: true });
    const copy = await checkIn({ scanned: qrPayload(code), organisationIds: [orgId], eventId });
    expect(copy).toMatchObject({ ok: false, reason: "already-scanned" });
  });

  it("only lets one of two gates in when the same code is scanned at once", async () => {
    const t = await db().ticket.findFirstOrThrow({ where: { order: { eventId }, scannedAt: null } });
    const both = await Promise.all([0, 1].map(() => checkIn({ scanned: qrPayload(t.code), organisationIds: [orgId] })));
    expect(both.filter((r) => r.ok)).toHaveLength(1);
  });

  it("rejects forged codes, other organisers and other events", async () => {
    const t = await db().ticket.findFirstOrThrow({ where: { order: { eventId }, scannedAt: null } });
    expect(await checkIn({ scanned: `SS1.${t.code}.0000000000000000`, organisationIds: [orgId] })).toMatchObject({ reason: "invalid" });
    expect(await checkIn({ scanned: qrPayload(t.code), organisationIds: ["someone-else"] })).toMatchObject({ reason: "invalid" });
    expect(await checkIn({ scanned: qrPayload(t.code), organisationIds: [orgId], eventId: "other" })).toMatchObject({ reason: "wrong-event" });
    expect(await checkIn({ scanned: t.code.toLowerCase(), organisationIds: [orgId] })).toMatchObject({ ok: true }); // typed by staff
  });
});

describe("rate limits", () => {
  it("allows up to the limit in a window, then resets", async () => {
    const now = new Date("2027-01-01T00:00:00Z");
    const hits = [];
    for (let i = 0; i < 4; i++) hits.push(await allow("test:key", 3, 60, now));
    expect(hits).toEqual([true, true, true, false]);
    expect(await allow("test:key", 3, 60, new Date(now.getTime() + 61_000))).toBe(true);
  });
});
