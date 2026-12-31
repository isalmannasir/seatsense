"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Link2, MessageSquare, Send, Timer } from "lucide-react";
import { nudgeAction } from "./actions";

type Pending = { id: string; name: string; link: string; nudged: boolean };

export function SplitLive({ splitId, status, expiresAt, pending }: { splitId: string; status: string; expiresAt: string; pending: Pending[] }) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const [sent, setSent] = useState<string | null>(null);
  const [manual, setManual] = useState<{ id: string; name: string; sms: string }[]>([]);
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
        Time ran out before everyone paid, so the seats went back on sale. Anyone who already paid gets their money back.
      </div>
    );
  }

  if (!pending.length) return <p className="mt-4 text-center text-[14px] text-muted">Everyone else has paid. Pay your share to get the tickets.</p>;
  const left = Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000));
  const who = pending[0];
  const names = pending.map((p) => p.name.split(" ")[0]);
  const whoLabel = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

  return (
    <>
      <p className="mt-5 flex items-center gap-3.5 rounded-[20px] border border-[#5b1636] bg-[#3a0e27] px-4 py-3.5 text-[14px] leading-snug">
        <Timer className="size-5 shrink-0 text-[#f472b6]" strokeWidth={1.75} />
        <span>
          Seats held for {whoLabel} for <b className="tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>. Send {names.length === 1 ? "them" : "everyone"} a reminder by text.
        </span>
      </p>
      {who && (
        <button
          disabled={busy}
          onClick={() =>
            start(async () => {
              const res = await nudgeAction(splitId, pending.map((p) => p.id));
              const texted = res.filter((r) => r.queued).map((r) => pending.find((p) => p.id === r.id)!.name.split(" ")[0]);
              const todo = res.filter((r) => !r.queued).map((r) => ({ id: r.id, name: pending.find((p) => p.id === r.id)!.name, sms: r.sms }));
              setManual(todo);
              // Only claim a send that really happened.
              setSent(texted.length ? `Texting ${texted.join(", ")} now.` : null);
              if (todo.length === 1) window.location.href = todo[0]!.sms;
            })
          }
          className="btn-grad mt-4 flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full text-[16px] font-semibold disabled:opacity-60"
          data-testid="nudge"
        >
          <Send className="size-5" strokeWidth={1.75} /> Nudge {names.length === 1 ? names[0] : "everyone"}
        </button>
      )}
      {manual.length > 0 && (
        <div className="mt-3 grid gap-2" data-testid="manual-reminders">
          <p className="text-center text-[13px] text-muted">Send each reminder from your phone:</p>
          {manual.map((m) => (
            <a key={m.id} href={m.sms} className="flex h-11 items-center justify-center gap-2 rounded-full border border-line-2 bg-panel-2 text-[14.5px] font-semibold">
              <MessageSquare className="size-4" strokeWidth={1.75} /> Text {m.name.split(" ")[0]}
            </a>
          ))}
        </div>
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
