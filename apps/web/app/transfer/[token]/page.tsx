import Link from "next/link";
import { fmtDay, fmtTime, transferByToken } from "@seatsense/core";
import { AuthShell } from "@/components/auth-shell";
import { currentViewer } from "@/lib/session";
import { AcceptTicket } from "./accept-ticket";

export const dynamic = "force-dynamic";

/** A friend sent you a ticket. Accepting moves it to your account with a new code. */
export default async function TransferPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [tr, viewer] = await Promise.all([transferByToken(token), currentViewer()]);
  if (!tr) {
    return (
      <AuthShell title="This ticket link has run out" sub="It may have been accepted, cancelled by the sender, or the event has started. Ask your friend to send it again.">
        <Link href="/" className="text-[15px] font-semibold text-brand">Go to SeatSense</Link>
      </AuthShell>
    );
  }
  const e = tr.ticket.order.event;
  const here = `/transfer/${token}`;
  return (
    <AuthShell title={`${tr.fromName.split(" ")[0]} sent you a ticket`} sub={`${e.title} · ${fmtDay(e.startsAt)}, ${fmtTime(e.startsAt)} · ${e.venue.name}. Seat ${tr.ticket.eventSeat.seat.row}${tr.ticket.eventSeat.seat.number}, ${tr.ticket.eventSeat.tier.name}.`}>
      {viewer ? (
        viewer.email === tr.toEmail ? (
          <AcceptTicket token={token} />
        ) : (
          <p className="text-[15px] text-muted">This ticket was sent to {tr.toEmail}, but you&rsquo;re signed in as {viewer.email}. Sign in with {tr.toEmail} to accept it.</p>
        )
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-[14px] text-muted">Sent to {tr.toEmail}. Use an account on that email to accept it.</p>
          <Link href={`/signup?next=${encodeURIComponent(here)}`} className="btn-grad flex h-[52px] items-center justify-center rounded-full text-[16px] font-semibold">Create an account</Link>
          <Link href={`/signin?next=${encodeURIComponent(here)}`} className="text-center text-[15px] font-semibold text-white hover:text-brand">I already have an account</Link>
        </div>
      )}
    </AuthShell>
  );
}
