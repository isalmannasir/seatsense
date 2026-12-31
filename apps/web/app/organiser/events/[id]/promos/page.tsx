import { notFound } from "next/navigation";
import { db, fmtDay, fmtMoney, promosFor } from "@seatsense/core";
import { OrganiserNav } from "@/components/nav";
import { requireAdmin } from "@/lib/organiser";
import { NewPromo, TogglePromo } from "./promo-form";

export const dynamic = "force-dynamic";

export default async function PromosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireAdmin(`/organiser/events/${id}/promos`);
  const event = await db().event.findFirst({ where: { id, organisationId: { in: viewer.adminOrgIds } } });
  if (!event) notFound();
  const codes = await promosFor(id, viewer.adminOrgIds);
  return (
    <div className="min-h-dvh">
      <OrganiserNav active="promos" viewer={viewer} eventId={id} />
      <main className="mx-auto max-w-[900px] px-6 py-10">
        <p className="text-[14.5px] text-muted">{fmtDay(event.startsAt)} · {event.title}</p>
        <h1 className="mt-1 text-[44px] font-bold tracking-[-0.035em]">Promo codes</h1>
        <p className="mt-1 text-[15px] text-muted">Fans enter a code at checkout when paying for the whole group. The bigger of the code and the group discount applies; they don&rsquo;t add up.</p>
        {codes.length > 0 && (
          <ul className="panel mt-6 divide-y divide-line">
            {codes.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4" data-testid="promo-row">
                <div>
                  <p className="text-[16px] font-semibold tracking-wide">{c.code} {!c.active && <span className="ml-2 text-[12.5px] font-medium text-muted">Off</span>}</p>
                  <p className="text-[13.5px] text-muted">
                    {c.percentOff ? `${c.percentOff}% off` : `${fmtMoney(c.amountOff ?? 0)} off`} · used {c.used}
                    {c.maxUses ? ` of ${c.maxUses}` : ""} · {c.expiresAt ? `ends ${fmtDay(c.expiresAt)}` : "no end date"}
                  </p>
                </div>
                <TogglePromo eventId={id} id={c.id} active={c.active} />
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6"><NewPromo eventId={id} /></div>
      </main>
    </div>
  );
}
