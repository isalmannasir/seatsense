import { notFound } from "next/navigation";
import { CATEGORIES, eventForEdit, fmtDay, localInputs } from "@seatsense/core";
import { OrganiserNav } from "@/components/nav";
import { requireOrganiser } from "@/lib/organiser";
import { EditForm } from "./edit-form";

export const dynamic = "force-dynamic";

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireOrganiser(`/organiser/events/${id}/edit`);
  const data = await eventForEdit(id, viewer.organisationIds);
  if (!data) notFound();
  const { event, sold, paidOrders } = data;
  const { date, time } = localInputs(event.startsAt);
  const city = process.env["APP_CITY"] || "New York";
  return (
    <div className="min-h-dvh">
      <OrganiserNav active="edit" viewer={viewer} eventId={id} />
      <main className="mx-auto max-w-[1100px] px-6 py-10 lg:px-[62px]">
        <p className="text-[14.5px] text-muted">{fmtDay(event.startsAt)} · {event.venue.name}</p>
        <h1 className="mt-1 text-[44px] font-bold tracking-[-0.035em]">Edit event</h1>
        {event.status === "CANCELLED" ? (
          <div role="status" className="mt-6 rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-4 text-[15px]" data-testid="cancelled-banner">
            This event is cancelled{event.cancelReason ? `: ${event.cancelReason}` : "."} It can't be edited. Paid orders are marked for refund.
          </div>
        ) : (
          <EditForm
            eventId={id}
            city={city}
            categories={[...CATEGORIES]}
            sold={sold}
            paidOrders={paidOrders}
            initial={{
              title: event.title, category: event.category, description: event.description, tags: event.tags, date, time,
              doorsMinutesBefore: Math.round((event.startsAt.getTime() - event.doorsAt.getTime()) / 6e4), gate: event.gate, cover: event.cover,
              tiers: event.tiers.map((t) => ({ id: t.id, name: t.name, price: t.price })),
            }}
            tierColors={event.tiers.map((t) => t.color)}
          />
        )}
      </main>
    </div>
  );
}
