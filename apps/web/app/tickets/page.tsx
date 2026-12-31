import Link from "next/link";
import { fmtClock, fmtDay, myTickets } from "@seatsense/core";
import { MobileShell } from "@/components/mobile-shell";
import { TicketCard } from "@/components/ticket-card";
import { baseUrl } from "@/lib/base-url";
import { qrSvg } from "@/lib/qr";
import { requireViewer } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function TicketsPage() {
  const viewer = await requireViewer("/tickets");
  const [orders, base] = await Promise.all([myTickets(viewer.userId), baseUrl()]);
  const first = viewer.name.split(" ")[0];
  const cards = await Promise.all(
    orders.map(async (o) => ({
      key: o.orderId,
      title: o.event.title,
      venue: `${o.event.venue.name}, ${o.event.venue.city}`,
      date: fmtDay(o.event.startsAt),
      gate: o.event.gate,
      doors: fmtClock(o.event.doorsAt),
      block: o.tier,
      row: o.row,
      seats: o.seats,
      cover: o.event.cover,
      holderLine: `${o.tickets.length} ticket${o.tickets.length > 1 ? "s" : ""} · ${first}${o.tickets.length > 1 ? ` + ${o.tickets.length - 1}` : ""}`,
      codes: await Promise.all(o.tickets.map(async (t) => ({ code: t.code, seat: t.seat, svg: await qrSvg(t.code) }))),
      shareBase: base,
    })),
  );

  return (
    <MobileShell viewer={viewer} tab="tickets">
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-[-0.03em]">Your tickets</h1>
        {cards.length > 0 && <span className="rounded-full bg-[#3d0a26] px-3 py-1 text-[14px] font-semibold text-[#f472b6]">{cards.length} upcoming</span>}
      </div>
      <div className="mt-5 space-y-6">
        {cards.length === 0 ? (
          <div className="panel p-6 text-center">
            <p className="text-[16px] font-semibold">No tickets yet</p>
            <p className="mt-1 text-[14px] text-muted">Describe the night you want and we&rsquo;ll find the seats.</p>
            <Link href="/discover" className="btn-grad mt-5 inline-flex h-11 items-center rounded-full px-5 text-[15px] font-semibold">Find events</Link>
          </div>
        ) : (
          cards.map(({ key, ...c }) => <TicketCard key={key} {...c} />)
        )}
      </div>
    </MobileShell>
  );
}
