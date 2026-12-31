import { db } from "./db";
import { chipsFor, matchScore, parseQuery, sanitizeFilters, type Chip, type Filters } from "./search";
import { maxTogether } from "./seats";

export type EventCard = {
  id: string;
  slug: string;
  title: string;
  category: string;
  cover: string;
  startsAt: Date;
  venue: string;
  minPrice: number;
  score: number | null;
};

async function catalogue(now: Date, category?: string) {
  const events = await db().event.findMany({
    where: { startsAt: { gt: now }, status: "ON_SALE", organisation: { approvedAt: { not: null } }, ...(category ? { category } : {}) },
    include: { venue: true, tiers: true, seats: { select: { status: true, heldUntil: true, seat: { select: { row: true, number: true, section: { select: { position: true } } } } } } },
    orderBy: { startsAt: "asc" },
  });
  return events.map((e) => {
    const seats = e.seats.map((s) => ({
      row: s.seat.row,
      number: s.seat.number,
      sectionPosition: s.seat.section.position,
      state: s.status === "AVAILABLE" || (s.status === "HELD" && (!s.heldUntil || s.heldUntil <= now)) ? ("available" as const) : ("sold" as const),
    }));
    const minPrice = e.tiers.length ? Math.min(...e.tiers.map((t) => t.price)) : 0;
    return {
      card: { id: e.id, slug: e.slug, title: e.title, category: e.category, cover: e.cover, startsAt: e.startsAt, venue: `${e.venue.name}, ${e.venue.city}`, minPrice, score: null } as EventCard,
      scorable: { title: e.title, category: e.category, tags: e.tags, description: e.description, startsAt: e.startsAt, minPrice, maxTogether: maxTogether(seats) },
    };
  });
}

export async function listEvents(opts: { category?: string; now?: Date } = {}): Promise<EventCard[]> {
  return (await catalogue(opts.now ?? new Date(), opts.category)).map((c) => c.card);
}

/** Asks the AI service to turn the query into filters. Returns null (caller falls back to rules) on any problem. */
export async function aiParse(query: string, now: Date): Promise<Filters | null> {
  const url = process.env["AI_SERVICE_URL"];
  const token = process.env["AI_SERVICE_TOKEN"];
  if (!url || !token) return null;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/parse`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-ss-ai-token": token },
      body: JSON.stringify({ query, now: now.toISOString(), timezone: "Asia/Karachi" }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok?: boolean; filters?: unknown };
    return body.ok ? sanitizeFilters(body.filters) : null;
  } catch {
    return null;
  }
}

export type DiscoverResult = { query: string; filters: Filters; chips: Chip[]; source: "ai" | "rules"; results: EventCard[] };

/** Plain-language search (spec F1): filters from Claude (or rules), then ranking on normal data. */
/** `useAi: false` (for example, past the caller's rate limit) skips Claude and uses the rule parser. */
export async function discover(query: string, now = new Date(), opts: { useAi?: boolean } = {}): Promise<DiscoverResult> {
  const q = query.trim().slice(0, 300);
  const ai = q && opts.useAi !== false ? await aiParse(q, now) : null;
  const filters = ai ?? parseQuery(q, now);
  const items = await catalogue(now);
  const results = items
    .map((i) => ({ ...i.card, score: q ? matchScore(i.scorable, filters) : null }))
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || a.startsAt.getTime() - b.startsAt.getTime());
  return { query: q, filters, chips: chipsFor(filters), source: ai ? "ai" : "rules", results };
}

/** Records what a fan asked for when they open an event from search, for the organiser's "what fans ask" list. */
export async function recordSearch(input: { query: string; filters: Filters; eventId?: string }) {
  const q = input.query.trim().slice(0, 300);
  if (!q) return;
  const event = input.eventId ? await db().event.findUnique({ where: { id: input.eventId }, select: { id: true, organisationId: true } }) : null;
  await db().searchQuery.create({ data: { query: q, filters: input.filters, eventId: event?.id ?? null, organisationId: event?.organisationId ?? null } });
}

export async function eventBySlug(slug: string) {
  return db().event.findUnique({ where: { slug }, include: { venue: true, tiers: { orderBy: { position: "asc" } }, organisation: { select: { approvedAt: true, name: true, website: true } } } });
}
