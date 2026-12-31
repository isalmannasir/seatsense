"use client";

import { useState, useTransition } from "react";
import type { RefundDue } from "@seatsense/core";
import { fmtMoney } from "@seatsense/core/pure";
import { refundAllAction, refundOneAction, type RefundState } from "./actions";

/** Money owed back after a cancellation: refund each one, or all at once. */
export function RefundsPanel({ eventId, due }: { eventId: string; due: RefundDue[] }) {
  const [state, setState] = useState<RefundState>({});
  const [busy, start] = useTransition();
  const total = due.reduce((a, r) => a + r.amount, 0);
  const run = (fn: () => Promise<RefundState>) => start(async () => setState(await fn()));

  return (
    <section className="mt-5 rounded-[24px] border border-line bg-panel px-5 py-5" data-testid="refunds-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-semibold">Refunds due</h2>
          <p className="text-[14px] text-muted">
            {due.length ? `${due.length} payment${due.length === 1 ? "" : "s"}, ${fmtMoney(total)} in all. Card payments go back to the card they came from.` : "Everyone has been refunded."}
          </p>
        </div>
        {due.length > 0 && (
          <button type="button" disabled={busy} onClick={() => run(() => refundAllAction(eventId))} className="btn-grad h-11 rounded-full px-5 text-[15px] font-semibold disabled:opacity-60" data-testid="refund-all">
            {busy ? "Refunding…" : `Refund all ${fmtMoney(total)}`}
          </button>
        )}
      </div>
      {(state.error || state.done) && (
        <p role="status" className={`mt-3 text-[14px] ${state.error ? "text-red-300" : "text-emerald-300"}`}>{state.error ?? state.done}</p>
      )}
      {due.length > 0 && (
        <ul className="mt-4 divide-y divide-line">
          {due.map((r) => (
            <li key={`${r.kind}-${r.id}`} className="flex items-center justify-between gap-3 py-3 text-[14.5px]" data-testid="refund-row">
              <div className="min-w-0">
                <p className="truncate font-medium">{r.name}</p>
                <p className="text-[13px] text-muted">{r.byCard ? "Card" : "Test mode, no money moved"}{r.email ? ` · ${r.email}` : ""}</p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="font-semibold">{fmtMoney(r.amount)}</span>
                <button type="button" disabled={busy} onClick={() => run(() => refundOneAction(eventId, r.kind, r.id))} className="h-9 rounded-full border border-line-2 px-3.5 text-[13.5px] font-semibold hover:border-white/25 disabled:opacity-60">
                  Refund
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
