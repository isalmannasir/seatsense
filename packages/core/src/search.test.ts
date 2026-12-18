import { describe, expect, it } from "vitest";
import { chipsFor, matchScore, parseQuery, sanitizeFilters } from "./search";

// Friday 18 Dec 2026, 3 PM in Lahore.
const NOW = new Date("2026-12-18T10:00:00Z");

describe("parseQuery", () => {
  it("understands the example on the website", () => {
    const f = parseQuery("something fun with friends this weekend, live music, under Rs 5,000", NOW);
    expect(chipsFor(f).map((c) => c.label)).toEqual(["This weekend", "Group of 4", "Live music", "Under Rs 5,000"]);
    expect(f.when!.to).toBe("2026-12-20T19:00:00.000Z"); // Monday 00:00 PKT
  });

  it("reads group sizes, k amounts and free", () => {
    expect(parseQuery("seats together for 6 under 3k", NOW)).toMatchObject({ groupSize: 6, maxPrice: 3000 });
    expect(parseQuery("date night comedy tomorrow", NOW)).toMatchObject({ groupSize: 2, categories: ["Comedy"] });
    expect(parseQuery("free things to do with family", NOW).maxPrice).toBe(0);
    expect(parseQuery("cricket match for 3 people", NOW)).toMatchObject({ groupSize: 3, categories: ["Sports"] });
  });

  it("rejects bad AI output instead of trusting it", () => {
    expect(sanitizeFilters({ when: { label: "x", from: "nope", to: "nope" }, groupSize: 99, categories: ["Hacking"], maxPrice: -5 })).toEqual({ categories: [], keywords: [] });
    expect(sanitizeFilters("hi")).toBeNull();
  });
});

describe("matchScore", () => {
  const f = parseQuery("something fun with friends this weekend, live music, under Rs 5,000", NOW);
  const base = { title: "Sufi Nights Live", category: "Live music", tags: ["live music", "fun", "friends"], description: "", startsAt: new Date("2026-12-19T15:00:00Z"), minPrice: 4500, maxTogether: 6 };
  it("ranks a full match above near misses", () => {
    const full = matchScore(base, f);
    expect(full).toBeGreaterThanOrEqual(95);
    expect(matchScore({ ...base, startsAt: new Date("2026-12-26T15:00:00Z") }, f)).toBeLessThan(full);
    expect(matchScore({ ...base, category: "Comedy", tags: ["comedy"] }, f)).toBeLessThan(full);
    expect(matchScore({ ...base, maxTogether: 3 }, f)).toBeLessThan(full);
  });
});
