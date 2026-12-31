import { notFound } from "next/navigation";
import { appleWalletOn, fmtClock, fmtDay, googleWalletOn, ticketByCode } from "@seatsense/core";
import { MobileShell } from "@/components/mobile-shell";
import { TicketCard } from "@/components/ticket-card";
import { baseUrl } from "@/lib/base-url";
import { qrSvg } from "@/lib/qr";
import { currentViewer } from "@/lib/session";

export const dynamic = "force-dynamic";

/** A single ticket a friend received by link. The code itself is the bearer credential. */
export default async function SharedTicketPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [t, viewer, base] = await Promise.all([ticketByCode(code), currentViewer(), baseUrl()]);
  if (!t || t.order.status !== "PAID") notFound();
  const e = t.order.event;
  const seat = `${t.eventSeat.seat.row}${t.eventSeat.seat.number}`;
  return (
    <MobileShell viewer={viewer} tab="tickets">
      <h1 className="mb-5 text-[30px] font-bold tracking-[-0.03em]">Your ticket</h1>
      <TicketCard
        title={e.title}
        venue={`${e.venue.name}, ${e.venue.city}`}
        date={fmtDay(e.startsAt)}
        gate={e.gate}
        doors={fmtClock(e.doorsAt)}
        block={t.eventSeat.tier.name}
        row={t.eventSeat.seat.row}
        seats={String(t.eventSeat.seat.number)}
        cover={e.cover}
        holderLine={`1 ticket · from ${t.holderName.split(" ")[0]}`}
        codes={[{ code: t.code, seat, svg: await qrSvg(t.code) }]}
        shareBase={base}
        wallet={{ apple: appleWalletOn(), google: googleWalletOn() }}
      />
    </MobileShell>
  );
}
