import Link from "next/link";
import { appleWalletOn, fmtClock, fmtDay, fmtMoney, googleWalletOn, myTickets, pendingTransfers } from "@seatsense/core";
import { MobileShell } from "@/components/mobile-shell";
import { TicketCard } from "@/components/ticket-card";
import { baseUrl } from "@/lib/base-url";
import { qrSvg } from "@/lib/qr";
import { requireViewer } from "@/lib/session";
import { TransferPanel } from "./transfer-panel";

export const dynamic = "force-dynamic";

export default async function TicketsPage() {
  const viewer = await requireViewer("/tickets");
  const [orders, base, sending] = await Promise.all([myTickets(viewer.userId), baseUrl(), pendingTransfers(viewer.userId)]);
  const first = viewer.name.split(" ")[0];
  const refunds = orders.filter((o) => o.status !== "PAID");
  const cards = await Promise.all(
    orders.filter((o) => o.status === "PAID").map(async (o) => ({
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
      wallet: { apple: appleWalletOn(), google: googleWalletOn() },
      transfer: o.event.startsAt > new Date() && o.event.status === "ON_SALE" ? o.tickets.map((t) => ({ id: t.id, seat: t.seat, pending: sending.get(t.id) ?? null })) : [],
    })),
  );

  return (
    <MobileShell viewer={viewer} tab="tickets">
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-[-0.03em]">Your tickets</h1>
        {cards.length > 0 && <span className="rounded-full bg-[#3d0a26] px-3 py-1 text-[14px] font-semibold text-[#f472b6]">{cards.length} upcoming</span>}
      </div>
      <div className="mt-5 space-y-6">
        {cards.length === 0 && refunds.length === 0 ? (
          <div className="panel p-6 text-center">
            <p className="text-[16px] font-semibold">No tickets yet</p>
            <p className="mt-1 text-[14px] text-muted">Describe the night you want and we&rsquo;ll find the seats.</p>
            <Link href="/discover" className="btn-grad mt-5 inline-flex h-11 items-center rounded-full px-5 text-[15px] font-semibold">Find events</Link>
          </div>
        ) : (
          cards.map(({ key, transfer, ...c }) => (
            <div key={key} className="space-y-6" data-testid="ticket-group">
              <TicketCard {...c} />
              {transfer.length > 0 && <TransferPanel tickets={transfer} />}
            </div>
          ))
        )}
        {refunds.map((o) => (
          <div key={o.orderId} className="panel p-5" data-testid="refund-order">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[16px] font-semibold">{o.event.title}</p>
                <p className="text-[13.5px] text-muted">{fmtDay(o.event.startsAt)} · {o.event.venue.name}</p>
              </div>
              <span className="shrink-0 rounded-full bg-red-500/15 px-2.5 py-1 text-[12.5px] font-semibold text-red-300">{o.event.status === "CANCELLED" ? "Cancelled" : "Refund"}</span>
            </div>
            <p className="mt-3 text-[14px] text-muted">
              {o.event.status === "CANCELLED"
                ? o.status === "REFUNDED"
                  ? `The organiser cancelled this event. ${fmtMoney(o.total)} has been refunded.`
                  : `The organiser cancelled this event, so these tickets no longer work. Refund due: ${fmtMoney(o.total)}.`
                : o.status === "REFUNDED"
                  ? `Your payment arrived after the seats were released, so no tickets were issued. ${fmtMoney(o.total)} has been refunded.`
                  : `Your payment arrived after the seats were released, so no tickets were issued. Refund due: ${fmtMoney(o.total)}.`}
            </p>
            {o.event.status === "CANCELLED" && o.event.cancelReason && <p className="mt-1 text-[13.5px] text-dim">&ldquo;{o.event.cancelReason}&rdquo;</p>}
          </div>
        ))}
      </div>
    </MobileShell>
  );
}
