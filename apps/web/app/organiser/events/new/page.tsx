import { CATEGORIES, db } from "@seatsense/core";
import { OrganiserNav } from "@/components/nav";
import { requireOrganiser } from "@/lib/organiser";
import { EventForm, type VenueOption } from "./event-form";

export const dynamic = "force-dynamic";

export default async function NewEventPage() {
  const viewer = await requireOrganiser("/organiser/events/new");
  const venues = await db().venue.findMany({
    where: { organisationId: { in: viewer.organisationIds } },
    include: { sections: { orderBy: { position: "asc" }, include: { seats: { select: { rowIndex: true } } } } },
    orderBy: { name: "asc" },
  });
  const options: VenueOption[] = venues.map((v) => ({
    id: v.id,
    name: v.name,
    layout: {
      rows: Math.max(0, ...v.sections.flatMap((s) => s.seats.map((x) => x.rowIndex + 1))),
      sections: v.sections.map((s) => ({ name: s.name, seats: s.seats.length ? s.seats.length / (Math.max(...s.seats.map((x) => x.rowIndex)) + 1) : 0 })),
    },
  }));
  return (
    <div className="min-h-dvh">
      <OrganiserNav active="events" viewer={viewer} />
      <main className="mx-auto max-w-[1600px] px-6 py-10 lg:px-[62px]">
        <h1 className="text-[44px] font-bold tracking-[-0.035em]">New event</h1>
        <p className="mt-1 text-[15px] text-muted">Every seat goes on sale as soon as you publish. Times are {process.env["APP_CITY"] || "New York"} time.</p>
        <EventForm venues={options} categories={[...CATEGORIES]} />
      </main>
    </div>
  );
}
