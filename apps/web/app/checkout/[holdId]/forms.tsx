"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { CreditCard, Timer, Users } from "lucide-react";
import { fmtMoney } from "@seatsense/core/pure";
import { payFullAction, splitAction, type CheckoutState } from "./actions";

type Seat = { id: string; label: string; price: number };

export function CheckoutForms({ holdId, expiresAt, total, seats, live }: { holdId: string; expiresAt: string; total: number; seats: Seat[]; live: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState<"full" | "split">("full");
  const [payError, setPayError] = useState<string | null>(null);
  const [paying, startPay] = useTransition();
  const [splitState, splitFormAction, splitting] = useActionState<CheckoutState, FormData>(splitAction.bind(null, holdId), {});
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000));
  const friends = seats.slice(1);

  return (
    <div className="mt-6 space-y-4">
      <p className="flex items-center gap-3 rounded-[18px] border border-[#4a122f] bg-[#3a0e27]/70 px-4 py-3 text-[14.5px]">
        <Timer className="size-5 text-[#f472b6]" strokeWidth={1.75} />
        <span>
          Seats held for you for <b className="tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>
        </span>
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <Choice active={mode === "full"} onClick={() => setMode("full")} icon={CreditCard} title="Pay for everyone" sub={`${fmtMoney(total)} now`} />
        <Choice active={mode === "split"} onClick={() => setMode("split")} disabled={seats.length < 2} icon={Users} title="Split the bill" sub={seats.length < 2 ? "Needs 2+ seats" : live ? "Everyone pays their share by card" : "Everyone pays their share"} />
      </div>

      {mode === "full" ? (
        <div className="panel p-6">
          <p className="text-[14px] text-muted">
            {live
              ? "You'll pay on Stripe's secure page. Your seats stay held while you pay."
              : "Test mode: payments go through the sandbox gateway until a live payment account is connected. No card is charged."}
          </p>
          {payError && <p className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-[14px] text-red-300">{payError}</p>}
          <button
            disabled={paying || left === 0}
            onClick={() => startPay(async () => setPayError((await payFullAction(holdId))?.error ?? null))}
            className="btn-grad mt-5 h-[54px] w-full rounded-full text-[17px] font-semibold disabled:opacity-60"
            data-testid="pay-full"
          >
            {paying ? (live ? "Opening Stripe…" : "Paying…") : live ? `Pay ${fmtMoney(total)} by card` : `Pay ${fmtMoney(total)}`}
          </button>
        </div>
      ) : (
        <form action={splitFormAction} className="panel space-y-4 p-6">
          <p className="text-[14px] text-muted">
            You pay seat {seats[0]!.label} now ({fmtMoney(seats[0]!.price)}). Each friend gets a link by text to pay for their own seat. We hold all the seats for 15 minutes while payments come in.
          </p>
          {friends.map((s, i) => (
            <div key={s.id} className="grid grid-cols-[64px_1fr_1fr] items-center gap-3">
              <span className="text-[14px] font-semibold">Seat {s.label}</span>
              <input name="name" required placeholder={`Friend ${i + 1} name`} aria-label={`Name for seat ${s.label}`} className="h-11 rounded-xl border border-line-2 bg-panel-2 px-3 text-[15px] outline-none placeholder:text-dim focus:border-brand/60" />
              <input name="phone" type="tel" placeholder="Mobile number" aria-label={`Mobile number for seat ${s.label}`} className="h-11 rounded-xl border border-line-2 bg-panel-2 px-3 text-[15px] outline-none placeholder:text-dim focus:border-brand/60" />
            </div>
          ))}
          {splitState.error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-[14px] text-red-300">{splitState.error}</p>}
          <button disabled={splitting || left === 0} className="btn-grad h-[54px] w-full rounded-full text-[17px] font-semibold disabled:opacity-60" data-testid="start-split">
            {splitting ? (live ? "Opening Stripe…" : "Setting up…") : `Pay my share · ${fmtMoney(seats[0]!.price)}`}
          </button>
        </form>
      )}
    </div>
  );
}

function Choice({ active, onClick, icon: Icon, title, sub, disabled }: { active: boolean; onClick: () => void; icon: typeof Users; title: string; sub: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`flex items-center gap-4 rounded-[22px] border px-5 py-4 text-left transition-colors disabled:opacity-50 ${active ? "border-brand/70 bg-[#2a0d1f]" : "border-line bg-panel-2 hover:border-line-2"}`}
    >
      <span className="grid size-11 place-items-center rounded-[14px] bg-[#3d0423] text-[#f472b6]">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <span>
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-[13.5px] text-muted">{sub}</span>
      </span>
    </button>
  );
}
