"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Link2, Send, Timer } from "lucide-react";
import { nudgeAction } from "./actions";

type Pending = { id: string; name: string; link: string; nudged: boolean };

export function SplitLive({ splitId, status, expiresAt, pending }: { splitId: string; status: string; expiresAt: string; pending: Pending[] }) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const [sent, setSent] = useState<string | null>(null);
  const [busy, start] = useTransition();
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    const r = setInterval(() => router.refresh(), 5000); // payments land from friends' phones
    return () => {
      clearInterval(t);
      clearInterval(r);
    };
  }, [router]);

  if (status === "PAID") {
    return (
      <div className="mt-6 rounded-[22px] border border-[#1f3d2b] bg-[#0f2418] px-5 py-4 text-[14.5px]">
        Everyone has paid. Your tickets are ready.
        <Link href="/tickets" className="btn-grad mt-4 flex h-[54px] items-center justify-center rounded-full text-[17px] font-semibold">See tickets</Link>
      </div>
    );
  }
  if (status === "CANCELLED") {
    return (
      <div className="mt-6 rounded-[22px] border border-line bg-panel px-5 py-4 text-[14.5px] text-muted">
        Time ran out before everyone paid, so the seats went back on sale. Paid shares are refunded.
      </div>
    );
  }

  const left = Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000));
  const who = pending[0];
  const names = pending.map((p) => p.name.split(" ")[0]);
  const whoLabel = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

  return (
    <>
      <p className="mt-5 flex items-center gap-3.5 rounded-[20px] border border-[#5b1636] bg-[#3a0e27] px-4 py-3.5 text-[14px] leading-snug">
        <Timer className="size-5 shrink-0 text-[#f472b6]" strokeWidth={1.75} />
        <span>
          Seats held for {whoLabel} for <b className="tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>. We&rsquo;ll remind {names.length === 1 ? "them" : "everyone"} on WhatsApp.
        </span>
      </p>
      {who && (
        <button
          disabled={busy}
          onClick={() =>
            start(async () => {
              for (const p of pending) await nudgeAction(splitId, p.id);
              setSent(`Reminder sent to ${whoLabel}.`);
            })
          }
          className="btn-grad mt-4 flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full text-[16px] font-semibold disabled:opacity-60"
          data-testid="nudge"
        >
          <Send className="size-5" strokeWidth={1.75} /> Nudge {names.length === 1 ? names[0] : "everyone"}
        </button>
      )}
      <button
        onClick={async () => {
          await navigator.clipboard.writeText(pending.map((p) => `${p.name}: ${p.link}`).join("\n"));
          setSent("Pay links copied. Paste them in your group chat.");
        }}
        className="mt-3 flex w-full items-center justify-center gap-2 text-[14px] font-semibold text-muted hover:text-white"
      >
        <Link2 className="size-4" /> Copy pay links
      </button>
      {sent && <p className="mt-2 text-center text-[13px] text-muted" role="status">{sent}</p>}
    </>
  );
}
