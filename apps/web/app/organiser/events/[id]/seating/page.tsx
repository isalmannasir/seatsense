import { notFound } from "next/navigation";
import { db, fmtMoney, seatMap } from "@seatsense/core";
import { OrganiserNav } from "@/components/nav";
import { requireOrganiser } from "@/lib/organiser";

export const dynamic = "force-dynamic";

export default async function SeatingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireOrganiser(`/organiser/events/${id}/seating`);
  const event = await db().event.findFirst({ where: { id, organisationId: { in: viewer.organisationIds } } });
  if (!event) notFound();
  const map = await seatMap(id);
  return (
    <div className="min-h-dvh">
      <OrganiserNav active="seating" viewer={viewer} eventId={id} />
      <main className="mx-auto max-w-[1600px] px-6 py-10 lg:px-[62px]">
        <h1 className="text-[36px] font-bold tracking-[-0.03em]">{event.title}: seating and prices</h1>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {map.tiers.map((t) => (
            <div key={t.id} className="rounded-[22px] border border-line bg-panel px-5 py-4">
              <p className="flex items-center gap-2 text-[15px] font-semibold"><span className="size-3 rounded-[3px]" style={{ background: t.color }} /> {t.name}</p>
              <p className="mt-1 text-[26px] font-bold">{t.price === 0 ? "Free" : fmtMoney(t.price)}</p>
              <p className="text-[13px] text-muted">{map.seats.filter((s) => s.tierId === t.id).length} seats · {t.accessNote ?? "No access note"}</p>
            </div>
          ))}
        </div>
        <div className="panel mt-6 overflow-x-auto p-8">
          <div className="mx-auto flex w-fit flex-col gap-2">
            {map.rows.map((r) => (
              <div key={r} className="flex items-center gap-3">
                <span className="w-4 text-[12px] text-dim">{r}</span>
                {map.sections.map((sec) => (
                  <div key={sec.position} className="mr-5 flex gap-1.5">
                    {map.seats.filter((s) => s.row === r && s.sectionPosition === sec.position).map((s) => (
                      <span key={s.id} title={`${s.row}${s.number}`} className="h-5 w-[22px] rounded-[5px]" style={{ background: s.state === "available" ? map.tiers.find((t) => t.id === s.tierId)!.color : s.state === "sold" ? "#292532" : "#db2777" }} />
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-[13px] text-muted">Editing prices and blocks comes with price rules after the MVP. Pink seats are on hold right now.</p>
        </div>
      </main>
    </div>
  );
}
