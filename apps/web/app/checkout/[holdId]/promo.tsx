"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { applyPromoAction, removePromoAction } from "./actions";

/** Promo code box under the price. Codes apply when paying for everyone. */
export function PromoField({ holdId, applied }: { holdId: string; applied: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  if (applied)
    return (
      <p className="mt-4 flex items-center justify-between text-[14px]" data-testid="promo-applied">
        <span>Code <b>{applied}</b> applied</span>
        <button type="button" disabled={busy} onClick={() => start(async () => (await removePromoAction(holdId), router.refresh()))} className="font-semibold text-muted hover:text-white">Remove</button>
      </p>
    );
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-4 text-[14px] font-semibold text-muted hover:text-white" data-testid="promo-open">
        Have a promo code?
      </button>
    );
  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        const code = String(new FormData(e.currentTarget).get("code") ?? "");
        start(async () => {
          const r = await applyPromoAction(holdId, code);
          setError(r.error ?? null);
          if (!r.error) router.refresh();
        });
      }}
    >
      <div className="flex gap-2">
        <input name="code" aria-label="Promo code" required autoCapitalize="characters" placeholder="CODE" className="h-11 min-w-0 flex-1 rounded-xl border border-line-2 bg-panel-2 px-3 text-[15px] uppercase outline-none focus:border-brand/60" />
        <button disabled={busy} className="h-11 rounded-xl border border-line-2 px-4 text-[14.5px] font-semibold hover:border-white/25 disabled:opacity-60" data-testid="promo-apply">
          {busy ? "…" : "Apply"}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-[13.5px] text-red-300">{error}</p>}
    </form>
  );
}
