import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { after } from "next/server";
import { fmtMoney, notifyWaitlist, splitView } from "@seatsense/core";
import { Cover } from "@/components/cover";
import { MobileShell } from "@/components/mobile-shell";
import { baseUrl } from "@/lib/base-url";
import { requireViewer } from "@/lib/session";
import { SplitLive } from "./split-live";

export const dynamic = "force-dynamic";

const AVATAR = ["#9333ea", "#a16207", "#475569", "#b45309", "#0f766e", "#be185d", "#4338ca", "#15803d"];

export default async function SplitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer(`/split/${id}`);
  const v = await splitView(id);
  if (!v || v.order.userId !== viewer.userId) notFound();
  if (v.order.status === "CANCELLED") after(() => notifyWaitlist(v.event.id)); // the split ran out and its seats came back
  const base = await baseUrl();
  const nums = v.seats.map((s) => s.seat.number);
  const tier = v.seats[0]?.tier.name ?? "";
  const row = [...new Set(v.seats.map((s) => s.seat.row))].join(", ");
  const pending = v.split.shares.filter((s) => s.status === "PENDING" && !s.isOwner);
  const myShare = v.split.shares.find((s) => s.isOwner && s.status === "PENDING" && v.order.status === "AWAITING_SHARES");
  const pct = v.total ? (v.collected / v.total) * 100 : 0;

  return (
    <MobileShell viewer={viewer} tab="tickets">
      <div className="flex items-center gap-3">
        <Link href="/tickets" aria-label="Back" className="-ml-1 p-1">
          <ArrowLeft className="size-[22px]" strokeWidth={2} />
        </Link>
        <h1 className="text-[23px] font-bold tracking-[-0.025em]">Split with friends</h1>
      </div>

      <div className="mt-5 rounded-[22px] border border-line bg-panel p-3.5">
        <Cover cover={v.event.cover} className="h-[110px] rounded-[18px]" iconClass="-right-2 -top-2 size-[96px]" />
        <div className="flex items-end justify-between px-1.5 pb-1 pt-3.5">
          <div>
            <p className="text-[15.5px] font-semibold">{v.event.title}</p>
            <p className="text-[12.5px] text-muted">
              {tier} · Row {row} · Seats {nums.length > 1 ? `${nums[0]}–${nums[nums.length - 1]}` : nums[0]}
            </p>
          </div>
          <p className="text-[22px] font-bold tracking-[-0.02em]">{fmtMoney(v.total)}</p>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between text-[14px]">
        <span className="text-muted">Collected</span>
        <span className="font-semibold" data-testid="collected">
          {fmtMoney(v.collected)} of {fmtMoney(v.total)}
        </span>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line">
        <div className="btn-grad h-full rounded-full" style={{ width: `${pct}%` }} />
      </div>

      <ul className="mt-2">
        {v.split.shares.map((s, i) => (
          <li key={s.id} className="flex items-center gap-3.5 border-b border-line py-3" data-testid="share">
            <span className="grid size-[38px] shrink-0 place-items-center rounded-full text-[14px] font-semibold" style={{ background: AVATAR[i % AVATAR.length] }}>
              {s.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px]">
                {s.name} {s.isOwner && <span className="text-[13px] text-muted">You</span>}
              </p>
              <p className="text-[12.5px] text-muted">
                Seat {s.seatLabel} · {fmtMoney(s.amount)}
              </p>
            </div>
            {s.status === "PAID" ? (
              <span className="rounded-full bg-[#17281f] px-2.5 py-0.5 text-[12.5px] font-semibold text-[#5cc283]">Paid</span>
            ) : s.status === "REFUND_DUE" ? (
              <span className="rounded-full bg-line px-2.5 py-0.5 text-[12.5px] font-semibold text-muted">Refund due</span>
            ) : (
              <span className="rounded-full bg-[#3a2118] px-2.5 py-0.5 text-[12.5px] font-semibold text-[#e0824c]">Pending</span>
            )}
          </li>
        ))}
      </ul>

      {myShare && (
        <Link href={`/pay/${myShare.token}`} className="btn-grad mt-5 flex h-[54px] items-center justify-center rounded-full text-[16px] font-semibold" data-testid="pay-my-share">
          Pay my share · {fmtMoney(myShare.amount)}
        </Link>
      )}

      <SplitLive
        splitId={v.split.id}
        status={v.order.status}
        expiresAt={v.split.expiresAt.toISOString()}
        pending={pending.map((s) => ({ id: s.id, name: s.name, link: `${base}/pay/${s.token}`, nudged: !!s.nudgedAt }))}
      />
    </MobileShell>
  );
}
