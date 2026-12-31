"use client";

import { useEffect, useState, useTransition } from "react";
import { CheckCircle2, Timer } from "lucide-react";
import { fmtMoney } from "@seatsense/core/pure";
import { payShareAction, payShareByCardAction } from "./actions";

export function PayButton({ token, amount, status, expired, expiresAt, live }: { token: string; amount: number; status: string; expired: boolean; expiresAt: string; live: boolean }) {
  const [done, setDone] = useState(status === "PAID");
  const [error, setError] = useState<string | null>(expired && status !== "PAID" ? "Time ran out on this split, so the seats went back on sale." : null);
  const [busy, start] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000));

  if (done)
    return (
      <p className="mt-6 flex items-center gap-3 rounded-[22px] border border-[#1f3d2b] bg-[#0f2418] px-5 py-4 text-[15px]" role="status">
        <CheckCircle2 className="size-6 text-[#4ade80]" /> Paid. Your seat is confirmed once everyone in the group has paid.
      </p>
    );
  return (
    <>
      {!error && (
        <p className="mt-5 flex items-center gap-3 rounded-[22px] border border-[#5b1636] bg-[#3a0e27] px-5 py-4 text-[15px]">
          <Timer className="size-6 text-[#f472b6]" strokeWidth={1.75} /> Held for you for <b className="tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>
        </p>
      )}
      {error && <p className="mt-5 rounded-[18px] bg-red-500/10 px-4 py-3 text-[14px] text-red-300">{error}</p>}
      <button
        disabled={busy || !!error}
        onClick={() =>
          start(async () => {
            const r = live ? await payShareByCardAction(token) : await payShareAction(token);
            if (r.ok) setDone(true);
            else setError(r.error ?? "Payment failed");
          })
        }
        className="btn-grad mt-5 h-[58px] w-full rounded-full text-[17px] font-semibold disabled:opacity-50"
        data-testid="pay-share"
      >
        {busy ? (live ? "Opening Stripe…" : "Paying…") : live ? `Pay ${fmtMoney(amount)} by card` : `Pay ${fmtMoney(amount)}`}
      </button>
      <p className="mt-3 text-center text-[12.5px] text-dim">
        {live ? "You'll pay on Stripe's secure page. If the group doesn't finish in time, your payment goes straight back to your card." : "Test mode: no card is charged until a live payment account is connected."}
      </p>
    </>
  );
}
