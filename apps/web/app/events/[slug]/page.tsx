import { notFound } from "next/navigation";
import { eventBySlug, fmtDay, fmtTime, matchScore, maxTogether, parseQuery, pickBest, recordSearch, seatMap } from "@seatsense/core";
import { FanNav } from "@/components/nav";
import { currentViewer } from "@/lib/session";
import { SeatPicker } from "./seat-picker";

export const dynamic = "force-dynamic";

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; group?: string; budget?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const [event, viewer] = await Promise.all([eventBySlug(slug), currentViewer()]);
  if (!event) notFound();

  const map = await seatMap(event.id, viewer?.userId);
  const q = (sp.q ?? "").trim().slice(0, 300);
  const filters = q ? parseQuery(q) : null;
  const group = Math.min(10, Math.max(1, Number(sp.group) || filters?.groupSize || 2));
  const budgetRaw = Number(sp.budget ?? filters?.maxPrice);
  const budget = Number.isFinite(budgetRaw) && budgetRaw > 0 ? budgetRaw : undefined;
  const score =
    filters &&
    matchScore(
      { title: event.title, category: event.category, tags: event.tags, description: event.description, startsAt: event.startsAt, minPrice: Math.min(...event.tiers.map((t) => t.price)), maxTogether: maxTogether(map.seats) },
      filters,
    );
  if (q && filters) await recordSearch({ query: q, filters, eventId: event.id });

  const aiPick = pickBest(map, group, budget);
  return (
    <div className="min-h-dvh">
      <FanNav active={event.category === "Live music" ? "concerts" : event.category === "Sports" ? "sports" : event.category === "Comedy" ? "comedy" : "experiences"} viewer={viewer} />
      <SeatPicker
        event={{ id: event.id, slug: event.slug, title: event.title, cover: event.cover, meta: `${fmtDay(event.startsAt)} · ${fmtTime(event.startsAt)} · ${event.venue.name}, ${event.venue.city}` }}
        map={map}
        aiPickIds={aiPick?.seatIds ?? []}
        group={group}
        budget={budget}
        score={score ?? null}
        signedIn={!!viewer}
        backHref={q ? `/?q=${encodeURIComponent(q)}` : "/"}
      />
    </div>
  );
}
