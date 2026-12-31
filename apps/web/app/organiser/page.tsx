import Link from "next/link";
import { Plus } from "lucide-react";
import { db, fmtDay, fmtTime, organisationsFor } from "@seatsense/core";
import { OrganiserNav } from "@/components/nav";
import { requireOrganiser } from "@/lib/organiser";

export const dynamic = "force-dynamic";

export default async function OrganiserEvents() {
  const viewer = await requireOrganiser("/organiser");
  const events = await db().event.findMany({
    where: { organisationId: { in: viewer.organisationIds } },
    include: { venue: true, _count: { select: { seats: true } } },
    orderBy: { startsAt: "asc" },
  });
  const waiting = (await organisationsFor(viewer.userId)).filter((o) => !o.approved);
  const sold = await db().eventSeat.groupBy({ by: ["eventId"], where: { eventId: { in: events.map((e) => e.id) }, status: "SOLD" }, _count: { _all: true } });
  const soldBy = new Map(sold.map((s) => [s.eventId, s._count._all]));
  return (
    <div className="min-h-dvh">
      <OrganiserNav active="events" viewer={viewer} />
      <main className="mx-auto max-w-[1600px] px-6 py-10 lg:px-[62px]">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-[44px] font-bold tracking-[-0.035em]">Your events</h1>
          {viewer.adminOrgIds.length > 0 && (
            <Link href="/organiser/events/new" className="btn-grad flex h-[48px] items-center gap-2 rounded-full px-6 text-[16px] font-semibold">
              <Plus className="size-5" /> New event
            </Link>
          )}
        </div>
        {waiting.map((o) => (
          <p key={o.id} role="status" className="mt-6 rounded-2xl border border-[#5b1636] bg-[#3a0e27] px-5 py-4 text-[15px]" data-testid="awaiting-approval">
            <b>{o.name}</b> is waiting for approval. Build your venues and events now; they go on sale once SeatSense has checked your account. We email you when that happens.
          </p>
        ))}
        <div className="mt-8 overflow-hidden rounded-[24px] border border-line bg-panel">
          {events.map((e) => {
            const s = soldBy.get(e.id) ?? 0;
            const pct = e._count.seats ? s / e._count.seats : 0;
            return (
              <Link key={e.id} href={`/organiser/events/${e.id}/sales`} className="grid grid-cols-[1fr_auto] items-center gap-6 border-b border-line px-6 py-5 last:border-0 hover:bg-white/[0.02] md:grid-cols-[1fr_260px_120px]">
                <div>
                  <p className="flex items-center gap-2 text-[17px] font-semibold">
                    {e.title}
                    {e.status === "CANCELLED" && <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[12px] font-semibold text-red-300">Cancelled</span>}
                  </p>
                  <p className="text-[14px] text-muted">{fmtDay(e.startsAt)} · {fmtTime(e.startsAt)} · {e.venue.name}, {e.venue.city}</p>
                </div>
                <div className="hidden h-2 overflow-hidden rounded-full bg-line md:block">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${pct * 100}%` }} />
                </div>
                <p className="text-right text-[15px] font-semibold">
                  {s.toLocaleString("en-US")} <span className="font-normal text-muted">/ {e._count.seats.toLocaleString("en-US")}</span>
                </p>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
