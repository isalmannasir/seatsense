import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { eventBySlug, fmtDay, fmtTime, matchScore, maxTogether, notifyWaitlist, parseQuery, pickBest, recordSearch, seatMap, waitlistEntry } from "@seatsense/core";
import { FanNav } from "@/components/nav";
import { currentViewer } from "@/lib/session";
import { SeatPicker } from "./seat-picker";
import { WaitlistPanel } from "./waitlist";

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
  if (!event.organisation.approvedAt && event.status !== "CANCELLED") {
    return (
      <div className="min-h-dvh">
        <FanNav viewer={viewer} />
        <main className="mx-auto max-w-[720px] px-6 py-16 text-center">
          <h1 className="text-[40px] font-bold tracking-[-0.035em]">{event.title}</h1>
          <p role="status" className="mt-6 rounded-[24px] border border-line bg-panel px-6 py-5 text-[16px] text-muted" data-testid="event-not-on-sale">
            Tickets aren&rsquo;t on sale yet. This organiser is new to SeatSense, and sales open once we&rsquo;ve checked their account.
          </p>
        </main>
      </div>
    );
  }
  if (event.status === "CANCELLED") {
    return (
      <div className="min-h-dvh">
        <FanNav viewer={viewer} />
        <main className="mx-auto max-w-[720px] px-6 py-16 text-center">
          <p className="text-[14.5px] text-muted">{fmtDay(event.startsAt)} · {event.venue.name}, {event.venue.city}</p>
          <h1 className="mt-2 text-[40px] font-bold tracking-[-0.035em]">{event.title}</h1>
          <div role="status" className="mt-6 rounded-[24px] border border-red-500/30 bg-red-500/10 px-6 py-5 text-[16px]" data-testid="event-cancelled">
            <p className="font-semibold">This event is cancelled.</p>
            {event.cancelReason && <p className="mt-1 text-muted">&ldquo;{event.cancelReason}&rdquo;</p>}
            <p className="mt-2 text-[14.5px] text-muted">If you bought tickets, your order is marked for a full refund. You&rsquo;ll find it under Tickets.</p>
          </div>
          <Link href="/discover" className="btn-grad mt-8 inline-flex h-12 items-center rounded-full px-6 text-[16px] font-semibold">Find other events</Link>
        </main>
      </div>
    );
  }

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
  const free = map.seats.filter((s) => s.state === "available").length;
  const fits = maxTogether(map.seats) >= group;
  const entry = viewer && !fits ? await waitlistEntry(event.id, viewer.userId) : null;
  // Seats from holds that ran out are free again: tell anyone waiting.
  if (free > 0) after(() => notifyWaitlist(event.id));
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
      {!fits && <WaitlistPanel eventId={event.id} slug={event.slug} group={group} soldOut={free === 0} signedIn={!!viewer} joined={entry && !entry.notifiedAt ? entry.groupSize : null} />}
    </div>
  );
}
