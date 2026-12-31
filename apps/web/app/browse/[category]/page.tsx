import { notFound } from "next/navigation";
import { listEvents, type EventCard } from "@seatsense/core";
import { FanNav } from "@/components/nav";
import { EventGrid } from "@/components/event-grid";
import { currentViewer } from "@/lib/session";

export const dynamic = "force-dynamic";

const PAGES: Record<string, { title: string; match: (e: EventCard) => boolean }> = {
  concerts: { title: "Concerts", match: (e) => e.category === "Live music" },
  sports: { title: "Sports", match: (e) => e.category === "Sports" },
  comedy: { title: "Comedy", match: (e) => e.category === "Comedy" },
  experiences: { title: "Experiences", match: (e) => ["Food", "Talks", "Theatre", "Family"].includes(e.category) },
};

export default async function BrowsePage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const page = PAGES[category];
  if (!page) notFound();
  const [viewer, all] = await Promise.all([currentViewer(), listEvents()]);
  const events = all.filter(page.match);
  return (
    <div className="glow-top min-h-dvh">
      <FanNav active={category} viewer={viewer} />
      <main className="mx-auto max-w-[1600px] px-6 pb-20 lg:px-[72px]">
        <div className="flex items-end justify-between pb-8 pt-12">
          <h1 className="text-[44px] font-bold tracking-[-0.035em] sm:text-[56px]">{page.title}</h1>
          <span className="text-[14.5px] text-muted">{events.length} upcoming</span>
        </div>
        {events.length ? <EventGrid events={events} /> : <p className="text-muted">Nothing on yet. Check back soon.</p>}
      </main>
    </div>
  );
}
