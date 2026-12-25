import { beforeAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { listEvents } from "./events";
import { pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";
import { createEvent, createVenue, InvalidInputError, type NewEvent } from "./venues";

let orgId: string;
let venueId: string;
const NOW = new Date("2026-12-25T15:00:00Z");

const base = (over: Partial<NewEvent> = {}): NewEvent => ({
  title: "Jazz at the Pier", category: "Live music", description: "Late sets.", tags: ["Jazz", "jazz", "late"],
  venueId, date: "2027-03-14", time: "20:00", doorsMinutesBefore: 60, gate: "2", cover: "music",
  tiers: [{ name: "Front", price: 6500, fromRow: 0, toRow: 1 }, { name: "Standard", price: 3500, fromRow: 2, toRow: 5 }],
  ...over,
});

beforeAll(async () => {
  const s = await seedDemo(NOW);
  orgId = s.org.id;
  const v = await createVenue(orgId, { name: "Pier 4 Hall", city: "New York", layout: { rows: 6, sections: [{ name: "Left", seats: 3 }, { name: "Center", seats: 6 }, { name: "Right", seats: 3 }] } });
  venueId = v.id;
});

describe("organisers create events", () => {
  it("puts every seat on sale with the right price block, in local time", async () => {
    const e = await createEvent(orgId, base(), NOW);
    expect(e.slug).toBe("jazz-at-the-pier");
    expect(e.startsAt.toISOString()).toBe("2027-03-15T00:00:00.000Z"); // 8 PM EDT, the first day of daylight saving
    expect(e.doorsAt.toISOString()).toBe("2027-03-14T23:00:00.000Z");
    expect(e.tags).toEqual(["jazz", "late"]);
    const seats = await db().eventSeat.findMany({ where: { eventId: e.id }, include: { tier: true, seat: true } });
    expect(seats).toHaveLength(72);
    expect(seats.every((s) => s.status === "AVAILABLE")).toBe(true);
    expect(seats.filter((s) => s.tier.name === "Front").map((s) => s.seat.row).sort()[0]).toBe("A");
    expect(new Set(seats.filter((s) => s.tier.name === "Standard").map((s) => s.seat.row))).toEqual(new Set(["C", "D", "E", "F"]));

    // Fans can find it and the seat picker works on it.
    expect((await listEvents({ now: NOW })).some((x) => x.id === e.id)).toBe(true);
    const pick = pickBest(await seatMap(e.id), 4)!;
    expect(pick.numbers).toHaveLength(4);
    expect(pick.sectionName).toBe("Center");
  });

  it("gives a second event with the same title its own link", async () => {
    const e = await createEvent(orgId, base(), NOW);
    expect(e.slug).toMatch(/^jazz-at-the-pier-[0-9a-f]{6}$/);
  });

  it("refuses rows in two blocks, missing rows, past dates and other organisers' venues", async () => {
    const bad = async (over: Partial<NewEvent>, org = orgId) => {
      const err = await createEvent(org, base(over), NOW).catch((e) => e);
      expect(err).toBeInstanceOf(InvalidInputError);
      return (err as Error).message;
    };
    expect(await bad({ tiers: [{ name: "A", price: 100, fromRow: 0, toRow: 3 }, { name: "B", price: 100, fromRow: 3, toRow: 5 }] })).toBe("Row D is in two price blocks.");
    expect(await bad({ tiers: [{ name: "A", price: 100, fromRow: 0, toRow: 4 }] })).toBe("Row F isn't in any price block.");
    expect(await bad({ date: "2026-12-01" })).toBe("The event must start in the future.");
    expect(await bad({ date: "2027-02-31" })).toBe("Enter a valid date and start time.");
    expect(await bad({}, "another-org")).toBe("Pick one of your venues.");
  });
});
