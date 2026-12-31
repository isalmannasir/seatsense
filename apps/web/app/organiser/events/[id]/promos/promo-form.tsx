"use client";

import { useState, useTransition } from "react";
import { createPromoAction, togglePromoAction, type PromoForm } from "./actions";

const FIELD = "mt-1 h-11 w-full rounded-xl border border-line-2 bg-panel-2 px-3 text-[15px] text-white outline-none focus:border-brand/60";

export function NewPromo({ eventId }: { eventId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <form
      className="panel space-y-4 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = Object.fromEntries(new FormData(form)) as unknown as PromoForm;
        start(async () => {
          const r = await createPromoAction(eventId, f);
          setError(r.error ?? null);
          if (!r.error) form.reset();
        });
      }}
    >
      <h2 className="text-[17px] font-semibold">New code</h2>
      <div className="grid gap-3 sm:grid-cols-[1fr_150px_120px]">
        <label className="text-[13.5px] text-muted">Code<input name="code" required placeholder="EARLYBIRD" className={`${FIELD} uppercase`} /></label>
        <label className="text-[13.5px] text-muted">
          Discount
          <select name="kind" className={FIELD} defaultValue="percent">
            <option value="percent">% off</option>
            <option value="amount">$ off</option>
          </select>
        </label>
        <label className="text-[13.5px] text-muted">Amount<input name="value" required inputMode="decimal" placeholder="10" className={FIELD} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[13.5px] text-muted">Use limit (optional)<input name="maxUses" inputMode="numeric" placeholder="No limit" className={FIELD} /></label>
        <label className="text-[13.5px] text-muted">Last day (optional)<input name="endsOn" type="date" className={FIELD} /></label>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[14px] text-red-300">{error}</p>}
      <button disabled={busy} className="btn-grad h-11 rounded-full px-5 text-[15px] font-semibold disabled:opacity-60" data-testid="create-promo">
        {busy ? "Saving…" : "Create code"}
      </button>
    </form>
  );
}

export function TogglePromo({ eventId, id, active }: { eventId: string; id: string; active: boolean }) {
  const [busy, start] = useTransition();
  return (
    <button type="button" disabled={busy} onClick={() => start(() => togglePromoAction(eventId, id, !active))} className="h-9 rounded-full border border-line-2 px-3.5 text-[13.5px] font-semibold text-muted hover:text-white disabled:opacity-60">
      {active ? "Turn off" : "Turn on"}
    </button>
  );
}
