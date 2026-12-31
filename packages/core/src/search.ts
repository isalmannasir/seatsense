import { addDays, atLocal, fmtMoney, localWeekday, startOfLocalDay } from "./time";

/** Filters understood from a plain-language query. Same shape whether Claude or the rule parser produced it. */
export type Filters = {
  when?: { label: string; from: string; to: string };
  groupSize?: number;
  categories: string[];
  maxPrice?: number;
  keywords: string[];
};

export type ChipKind = "when" | "group" | "category" | "price";
export type Chip = { kind: ChipKind; label: string };

export const CATEGORIES = ["Live music", "Sports", "Comedy", "Food", "Talks", "Theatre", "Family"] as const;

const CATEGORY_WORDS: Record<string, RegExp> = {
  "Live music": /\b(live music|music|concerts?|gigs?|bands?|sufi|qawwali|acoustic|unplugged|singer|dj)\b/,
  Sports: /\b(sports?|games?|basketball|baseball|football|soccer|hockey|nba|nfl|mlb|nhl|match(es)?|cricket)\b/,
  Comedy: /\b(comedy|stand[- ]?up|laughs?|funny|comedian)\b/,
  Food: /\b(food|eat|dinner|street food|market|foodie)\b/,
  Talks: /\b(talks?|books?|lit(erature)? fest|authors?|lecture|poetry)\b/,
  Theatre: /\b(theatre|theater|play|drama|musical)\b/,
  Family: /\b(family|kids|children)\b/,
};

const NUMBER_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10 };
const STOP = new Set(
  "a an the and or with for of to in on at this next some something somewhere me my our us we i want looking find under below less than over usd dollar dollars bucks k weekend tonight today tomorrow group people seats seat together".split(" "),
);

function parseAmount(raw: string, k: string | undefined): number {
  const n = Number(raw.replace(/,/g, ""));
  return k ? n * 1000 : n;
}

/** Rule-based parser: deterministic, free, and the fallback whenever the AI service is unavailable. */
export function parseQuery(query: string, now = new Date()): Filters {
  const q = query.toLowerCase().replace(/[’']/g, "'");
  const f: Filters = { categories: [], keywords: [] };

  // When
  const today = startOfLocalDay(now);
  const wd = localWeekday(now);
  const range = (label: string, from: Date, to: Date) => (f.when = { label, from: from.toISOString(), to: to.toISOString() });
  if (/\b(tonight|today)\b/.test(q)) range(/tonight/.test(q) ? "Tonight" : "Today", now, addDays(today, 1));
  else if (/\btomorrow\b/.test(q)) range("Tomorrow", addDays(today, 1), addDays(today, 2));
  else if (/\bnext weekend\b/.test(q)) {
    const fri = addDays(today, ((5 - wd + 7) % 7) + 7);
    range("Next weekend", atLocal(fri, 17), addDays(fri, 3));
  } else if (/\b(this )?weekend\b/.test(q)) {
    const fri = addDays(today, wd === 0 ? -2 : wd === 6 ? -1 : (5 - wd + 7) % 7);
    const from = new Date(Math.max(atLocal(fri, 17).getTime(), now.getTime()));
    range("This weekend", from, addDays(fri, 3));
  } else if (/\bnext week\b/.test(q)) {
    const mon = addDays(today, ((1 - wd + 7) % 7) || 7);
    range("Next week", mon, addDays(mon, 7));
  } else if (/\bthis week\b/.test(q)) range("This week", now, addDays(today, 7 - ((wd + 6) % 7)));
  else if (/\bthis month\b/.test(q)) range("This month", now, addDays(today, 30));

  // Group size
  const num = "(\\d{1,2}|two|three|four|five|six|seven|eight|ten)";
  const toN = (s: string) => NUMBER_WORDS[s] ?? Number(s);
  const g =
    q.match(new RegExp(`\\b(?:group of|for|party of|seats? for)\\s+${num}\\b`)) ??
    q.match(new RegExp(`\\b${num}\\s+(?:of us|people|friends|persons|tickets|seats|adults)\\b`));
  if (g?.[1]) f.groupSize = toN(g[1]);
  else if (/\b(date|couple|two of us|partner|wife|husband)\b/.test(q)) f.groupSize = 2;
  else if (/\b(solo|alone|just me|myself)\b/.test(q)) f.groupSize = 1;
  else if (/\b(friends|family|gang|squad)\b/.test(q)) f.groupSize = 4;
  if (f.groupSize !== undefined) f.groupSize = Math.min(10, Math.max(1, f.groupSize));

  // Price
  const p = q.match(/\b(?:under|below|less than|max(?:imum)?|budget(?: of)?|upto|up to|within)\s*(?:\$|usd\s*)?\s*([\d,]+(?:\.\d+)?)\s*(k)?\b/);
  if (p?.[1]) f.maxPrice = parseAmount(p[1], p[2]) * 100; // dollars to cents
  else if (/\bfree\b/.test(q)) f.maxPrice = 0;

  // Categories
  for (const [cat, re] of Object.entries(CATEGORY_WORDS)) if (re.test(q)) f.categories.push(cat);

  f.keywords = [...new Set(q.split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+k?$/.test(w)))].slice(0, 8);
  return f;
}

/** Validates filters that came back from the AI service, so a bad response can't break search. */
export function sanitizeFilters(raw: unknown): Filters | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const f: Filters = { categories: [], keywords: [] };
  const w = r["when"] as Record<string, unknown> | null | undefined;
  if (w && typeof w["label"] === "string" && !Number.isNaN(Date.parse(String(w["from"]))) && !Number.isNaN(Date.parse(String(w["to"])))) {
    f.when = { label: w["label"].slice(0, 30), from: new Date(String(w["from"])).toISOString(), to: new Date(String(w["to"])).toISOString() };
  }
  const gs = Number(r["groupSize"]);
  if (Number.isInteger(gs) && gs >= 1 && gs <= 10) f.groupSize = gs;
  const mp = Number(r["maxPrice"]);
  if (r["maxPrice"] !== null && r["maxPrice"] !== undefined && Number.isFinite(mp) && mp >= 0) f.maxPrice = Math.round(mp);
  if (Array.isArray(r["categories"])) f.categories = r["categories"].filter((c): c is string => (CATEGORIES as readonly string[]).includes(c as string));
  if (Array.isArray(r["keywords"])) f.keywords = r["keywords"].filter((k): k is string => typeof k === "string").map((k) => k.toLowerCase().slice(0, 30)).slice(0, 8);
  return f;
}

/** Chips in the order the design shows them: when, group, categories, price. */
export function chipsFor(f: Filters): Chip[] {
  const chips: Chip[] = [];
  if (f.when) chips.push({ kind: "when", label: f.when.label });
  if (f.groupSize) chips.push({ kind: "group", label: f.groupSize === 1 ? "Just you" : `Group of ${f.groupSize}` });
  for (const c of f.categories) chips.push({ kind: "category", label: c });
  if (f.maxPrice !== undefined) chips.push({ kind: "price", label: f.maxPrice === 0 ? "Free" : `Under ${fmtMoney(f.maxPrice)}` });
  return chips;
}

export type Scorable = {
  title: string;
  category: string;
  tags: string[];
  description: string;
  startsAt: Date;
  minPrice: number;
  /** Longest run of adjacent available seats in one row. */
  maxTogether: number;
};

/**
 * Match score 1-99. Soft filters: an event that misses one filter ranks lower instead of disappearing,
 * so "this weekend" still shows next Saturday's great gig below this weekend's.
 */
export function matchScore(e: Scorable, f: Filters): number {
  const tags = e.tags.map((t) => t.toLowerCase());
  const hay = `${e.title} ${e.category} ${tags.join(" ")} ${e.description}`.toLowerCase();

  let cat = 0.6;
  if (f.categories.length) {
    cat = f.categories.includes(e.category) ? 1 : f.categories.some((c) => tags.includes(c.toLowerCase())) ? 0.85 : 0.4;
  }
  let date = 0.8;
  if (f.when) {
    const from = Date.parse(f.when.from);
    const to = Date.parse(f.when.to);
    const t = e.startsAt.getTime();
    if (t >= from && t < to) date = 1;
    else {
      const daysOff = (t < from ? from - t : t - to) / 864e5;
      date = Math.max(0.2, 0.85 - daysOff * 0.06);
    }
  }
  let price = 0.85;
  if (f.maxPrice !== undefined) {
    price = e.minPrice <= f.maxPrice ? 1 : f.maxPrice === 0 ? 0 : Math.max(0, 1 - (e.minPrice - f.maxPrice) / f.maxPrice);
  }
  const group = (f.groupSize ?? 1) <= e.maxTogether ? 1 : 0;
  const kw = f.keywords.length ? f.keywords.filter((k) => hay.includes(k)).length / f.keywords.length : 0.7;

  const s = 0.38 * cat + 0.24 * date + 0.2 * price + 0.1 * group + 0.08 * kw;
  return Math.max(1, Math.min(99, Math.round(s * 100)));
}
