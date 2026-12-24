import { notFound } from "next/navigation";
import { db, fmtDay, fmtTime } from "@seatsense/core";
import { OrganiserNav } from "@/components/nav";
import { requireOrganiser } from "@/lib/organiser";
import { Scanner } from "./scanner";

export const dynamic = "force-dynamic";

/** Gate check-in for staff: scan with the phone camera or a handheld scanner, or type the code under the QR. */
export default async function CheckInPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireOrganiser(`/organiser/events/${id}/check-in`);
  const event = await db().event.findFirst({ where: { id, organisationId: { in: viewer.organisationIds } }, include: { venue: true } });
  if (!event) notFound();
  const [inside, sold] = await Promise.all([
    db().ticket.count({ where: { order: { eventId: id }, scannedAt: { not: null } } }),
    db().ticket.count({ where: { order: { eventId: id, status: "PAID" } } }),
  ]);
  return (
    <div className="min-h-dvh">
      <OrganiserNav active="check-in" viewer={viewer} eventId={id} />
      <main className="mx-auto max-w-[720px] px-6 py-10">
        <h1 className="text-[36px] font-bold tracking-[-0.035em]">Gate check-in</h1>
        <p className="mt-1 text-[15px] text-muted">
          {event.title} · {fmtDay(event.startsAt)} · {fmtTime(event.startsAt)} · {event.venue.name}
        </p>
        <p className="mt-4 text-[15px]" data-testid="inside">
          <b className="text-[20px]">{inside}</b> <span className="text-muted">of {sold} tickets checked in</span>
        </p>
        <Scanner eventId={id} />
      </main>
    </div>
  );
}
