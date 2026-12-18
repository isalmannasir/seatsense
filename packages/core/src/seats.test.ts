import { beforeAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { seedDemo } from "./seed";
import { describePick, holdSeats, pickBest, priceFor, releaseHold, seatMap, SeatsTakenError } from "./seats";

let eventId: string;
let fanId: string;
let otherId: string;

beforeAll(async () => {
  const s = await seedDemo();
  eventId = s.events[0]!.id;
  fanId = s.fan.id;
  otherId = (await db().user.findFirstOrThrow({ where: { email: "hamza@seatsense.demo" } })).id;
});

describe("pickBest", () => {
  it("picks Row E 11-14 for a group of 4 with a Rs 5,000 budget, like the design", async () => {
    const map = await seatMap(eventId);
    const pick = pickBest(map, 4, 5000)!;
    expect(pick.row).toBe("E");
    expect(pick.numbers).toEqual([11, 12, 13, 14]);
    expect(pick.reason).toBe("Row E, centre block: together, clear view of the stage, 30 m from the nearest exit. Within your Rs 5,000 per-person budget.");
    expect(pick.facts).toEqual({ view: "Clear, centre-stage", access: "Gate 3, lift to Gold", together: "All 4 seats side by side" });
  });

  it("explains a selection that is not together", async () => {
    const map = await seatMap(eventId);
    const a = map.seats.find((s) => s.row === "E" && s.number === 7)!;
    const b = map.seats.find((s) => s.row === "F" && s.number === 8)!;
    expect(describePick(map, [a, b]).facts.together).toBe("Seats 7, 8, not side by side");
  });

  it("prices like the design: 4 x Gold = 18,000 + 720 fee - 900 group discount", () => {
    expect(priceFor([4500, 4500, 4500, 4500])).toEqual({ subtotal: 18000, fee: 720, discount: 900, total: 17820 });
  });
});

describe("holds", () => {
  it("never lets two fans hold the same seat", async () => {
    const map = await seatMap(eventId);
    const ids = map.seats.filter((s) => s.row === "G" && s.state === "available").slice(0, 3).map((s) => s.id);
    const results = await Promise.allSettled([
      holdSeats({ userId: fanId, eventId, eventSeatIds: ids }),
      holdSeats({ userId: otherId, eventId, eventSeatIds: ids.slice(1) }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(SeatsTakenError);
    const held = await db().eventSeat.count({ where: { id: { in: ids }, status: "HELD" } });
    expect(held).toBe(results[0]!.status === "fulfilled" ? 3 : 2);
  });

  it("is all or none, replaces the fan's earlier hold, and expires on its own", async () => {
    const map = await seatMap(eventId);
    const sold = map.seats.find((s) => s.state === "sold")!;
    const free = map.seats.filter((s) => s.row === "J" && s.state === "available").slice(0, 2);
    await expect(holdSeats({ userId: otherId, eventId, eventSeatIds: [free[0]!.id, sold.id] })).rejects.toBeInstanceOf(SeatsTakenError);
    expect(await db().eventSeat.count({ where: { id: free[0]!.id, status: "HELD" } })).toBe(0);

    const past = new Date(Date.now() - 11 * 6e4);
    const h1 = await holdSeats({ userId: otherId, eventId, eventSeatIds: [free[0]!.id], now: past });
    // Expired hold: anyone can take the seat now.
    const h2 = await holdSeats({ userId: fanId, eventId, eventSeatIds: [free[0]!.id, free[1]!.id] });
    const mine = await seatMap(eventId, fanId);
    expect(mine.myHold!.seatIds.sort()).toEqual([free[0]!.id, free[1]!.id].sort());
    expect(h1.id).not.toBe(h2.id);

    // A new pick releases the old one.
    const other = map.seats.filter((s) => s.row === "I" && s.state === "available").slice(0, 1);
    await holdSeats({ userId: fanId, eventId, eventSeatIds: other.map((s) => s.id) });
    expect(await db().eventSeat.count({ where: { id: { in: free.map((s) => s.id) }, status: "AVAILABLE" } })).toBe(2);
    const latest = await seatMap(eventId, fanId);
    await releaseHold(latest.myHold!.id, fanId);
    expect((await seatMap(eventId, fanId)).myHold).toBeNull();
  });
});
