import { notFound } from "next/navigation";
import { fmtDay, fmtMoney, fmtTime, paymentsLive, shareByToken } from "@seatsense/core";
import { Cover } from "@/components/cover";
import { MobileShell } from "@/components/mobile-shell";
import { currentViewer } from "@/lib/session";
import { PayButton } from "./pay-button";

export const dynamic = "force-dynamic";

/** A friend's pay-your-share page, opened from the text message link. The token in the link is the credential. */
export default async function PaySharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [share, viewer] = await Promise.all([shareByToken(token), currentViewer()]);
  if (!share) notFound();
  const { order } = share.split;
  const e = order.event;
  const expired = share.split.expiresAt <= new Date() || order.status === "CANCELLED";
  return (
    <MobileShell viewer={viewer}>
      <p className="text-[14px] text-muted">{share.isOwner ? "Your seat in the group" : `${order.user.name} is holding a seat for you`}</p>
      <h1 className="mt-1 text-[28px] font-bold tracking-[-0.03em]">Pay your share</h1>
      <div className="mt-5 rounded-[26px] border border-line bg-panel p-3.5">
        <Cover cover={e.cover} className="h-[120px] rounded-[18px]" iconClass="-right-2 -top-2 size-[100px]" />
        <div className="px-1.5 pb-1 pt-3.5">
          <p className="text-[18px] font-semibold">{e.title}</p>
          <p className="text-[13.5px] text-muted">
            {fmtDay(e.startsAt)} · {fmtTime(e.startsAt)} · {e.venue.name}
          </p>
          <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
            <span className="text-[15px]">Seat {share.seatLabel}</span>
            <span className="text-[24px] font-bold">{fmtMoney(share.amount)}</span>
          </div>
        </div>
      </div>
      <PayButton token={token} amount={share.amount} status={share.status} expired={expired} expiresAt={share.split.expiresAt.toISOString()} live={paymentsLive()} />
    </MobileShell>
  );
}
