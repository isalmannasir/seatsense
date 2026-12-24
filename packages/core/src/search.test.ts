import { describe, expect, it } from "vitest";
import { chipsFor, matchScore, parseQuery, sanitizeFilters } from "./search";

// Friday 18 Dec 2026, 3 PM in New York (EST).
const NOW = new Date("2026-12-18T20:00:00Z");

describe("parseQuery", () => {
  it("understands the example on the website", () => {
    const f = parseQuery("something fun with friends this weekend, live music, under $50", NOW);
    expect(chipsFor(f).map((c) => c.label)).toEqual(["This weekend", "Group of 4", "Live music", "Under $50"]);
    expect(f.when!.to).toBe("2026-12-21T05:00:00.000Z"); // Monday 00:00 EST
  });

  it("reads group sizes, k amounts and free", () => {
    expect(parseQuery("seats together for 6 under $30", NOW)).toMatchObject({ groupSize: 6, maxPrice: 3000 });
    expect(parseQuery("concert under 1k", NOW).maxPrice).toBe(100000);
    expect(parseQuery("comedy under 40 dollars", NOW).maxPrice).toBe(4000);
    expect(parseQuery("date night comedy tomorrow", NOW)).toMatchObject({ groupSize: 2, categories: ["Comedy"] });
    expect(parseQuery("free things to do with family", NOW).maxPrice).toBe(0);
    expect(parseQuery("basketball game for 3 people", NOW)).toMatchObject({ groupSize: 3, categories: ["Sports"] });
  });

  it("rejects bad AI output instead of trusting it", () => {
    expect(sanitizeFilters({ when: { label: "x", from: "nope", to: "nope" }, groupSize: 99, categories: ["Hacking"], maxPrice: -5 })).toEqual({ categories: [], keywords: [] });
    expect(sanitizeFilters("hi")).toBeNull();
  });
});

describe("matchScore", () => {
  const f = parseQuery("something fun with friends this weekend, live music, under $50", NOW);
  const base = { title: "Sufi Nights Live", category: "Live music", tags: ["live music", "fun", "friends"], description: "", startsAt: new Date("2026-12-20T01:00:00Z"), minPrice: 4500, maxTogether: 6 };
  it("ranks a full match above near misses", () => {
    const full = matchScore(base, f);
    expect(full).toBeGreaterThanOrEqual(95);
    expect(matchScore({ ...base, startsAt: new Date("2026-12-27T01:00:00Z") }, f)).toBeLessThan(full);
    expect(matchScore({ ...base, category: "Comedy", tags: ["comedy"] }, f)).toBeLessThan(full);
    expect(matchScore({ ...base, maxTogether: 3 }, f)).toBeLessThan(full);
  });
});

describe("time zone", () => {
  it("keeps 8 PM at 8 PM across the daylight-saving change", async () => {
    const { addDays, atLocal, fmtTime, startOfLocalDay } = await import("./time");
    const sat = atLocal(new Date("2027-03-13T17:00:00Z"), 20); // Sat 13 Mar 2027, the day before clocks go forward
    expect(sat.toISOString()).toBe("2027-03-14T01:00:00.000Z"); // 8 PM EST
    const sun = addDays(sat, 1);
    expect(sun.toISOString()).toBe("2027-03-15T00:00:00.000Z"); // 8 PM EDT
    expect(fmtTime(sun)).toBe("8 PM");
    expect(startOfLocalDay(sun).toISOString()).toBe("2027-03-14T05:00:00.000Z");
  });

  it("formats cents as dollars", async () => {
    const { fmtMoney } = await import("./time");
    expect([fmtMoney(4500), fmtMoney(17820), fmtMoney(0)]).toEqual(["$45", "$178.20", "$0"]);
  });
});
