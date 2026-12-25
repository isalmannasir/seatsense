import { Banknote, CalendarDays, Music, Search, Sparkles, Users, type LucideIcon } from "lucide-react";
import { allow, discover, LIMITS, listEvents, type ChipKind } from "@seatsense/core";
import { clientIp } from "@/lib/client-ip";
import { FanNav } from "@/components/nav";
import { EventGrid } from "@/components/event-grid";
import { currentViewer } from "@/lib/session";

export const dynamic = "force-dynamic";

const CHIP_ICON: Record<ChipKind, LucideIcon> = { when: CalendarDays, group: Users, category: Music, price: Banknote };

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const viewer = await currentViewer();
  const query = q.trim();
  // Each AI search costs money, so cap it per visitor; past the cap the rule parser still answers.
  const useAi = query ? await allow(`ai:ip:${await clientIp()}`, ...LIMITS.aiSearchPerIp) : false;
  const result = query ? await discover(query, new Date(), { useAi }) : null;
  const events = result?.results ?? (await listEvents());

  const link = new URLSearchParams();
  if (result) {
    link.set("q", result.query);
    if (result.filters.groupSize) link.set("group", String(result.filters.groupSize));
    if (result.filters.maxPrice) link.set("budget", String(result.filters.maxPrice));
  }

  return (
    <div className="glow-top min-h-dvh">
      <FanNav active="discover" viewer={viewer} />
      <main className="mx-auto max-w-[1600px] px-6 pb-20 lg:px-[72px]">
        <h1 className="pt-12 text-[40px] font-bold leading-[1.05] tracking-[-0.04em] sm:text-[58px]">
          Tell us the vibe. <span className="text-grad">We&rsquo;ll find the seats.</span>
        </h1>

        <form action="/discover" className="search-ring mt-8 flex h-[72px] items-center gap-4 rounded-[24px] bg-panel-2 pl-6 pr-3">
          <Sparkles className="size-6 shrink-0 text-brand" strokeWidth={1.75} aria-hidden />
          <input
            name="q"
            defaultValue={query}
            aria-label="Describe the night you want"
            placeholder="something fun with friends this weekend, live music, under $50"
            className="h-full min-w-0 flex-1 bg-transparent text-[19px] text-white caret-brand outline-none placeholder:text-dim"
            maxLength={300}
            autoComplete="off"
          />
          <button className="btn-grad flex h-12 shrink-0 items-center gap-2 rounded-full px-5 text-[15px] font-semibold">
            <Search className="size-[18px]" strokeWidth={2} /> Find events
          </button>
        </form>

        <div className="mt-6 flex min-h-8 flex-wrap items-center gap-2.5 text-[14.5px]">
          {result && result.chips.length > 0 && (
            <>
              <span className="mr-1 text-muted">AI understood:</span>
              {result.chips.map((c) => {
                const Icon = CHIP_ICON[c.kind];
                return (
                  <span key={c.label} data-chip className="inline-flex items-center gap-1.5 rounded-full bg-chip px-3.5 py-1.5 text-[13.5px] font-semibold">
                    <Icon className="size-[15px]" strokeWidth={1.75} /> {c.label}
                  </span>
                );
              })}
            </>
          )}
          <span className="ml-auto text-muted">
            {events.length} event{events.length === 1 ? "" : "s"} · {result ? "sorted by match" : "soonest first"}
          </span>
        </div>

        <div className="mt-6">
          <EventGrid events={events} linkQuery={link.toString()} />
        </div>
      </main>
    </div>
  );
}
