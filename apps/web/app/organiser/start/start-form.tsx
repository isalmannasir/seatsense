"use client";

import { useState, useTransition } from "react";
import { startOrganisationAction } from "./actions";

const FIELD = "mt-1.5 w-full rounded-2xl border border-line-2 bg-panel-2 px-4 text-[16px] outline-none placeholder:text-dim focus:border-brand/60";

export function StartForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <form
      className="panel space-y-4 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const v = (k: string) => String(f.get(k) ?? "");
        start(async () => setError((await startOrganisationAction({ name: v("name"), website: v("website"), about: v("about") })).error ?? null));
      }}
    >
      <label className="block text-[14px] text-muted">
        Organisation name
        <input name="name" required maxLength={80} placeholder="Harbor Hall Presents" className={`${FIELD} h-12`} />
      </label>
      <label className="block text-[14px] text-muted">
        Website or social page (optional)
        <input name="website" placeholder="harborhall.com" className={`${FIELD} h-12`} />
      </label>
      <label className="block text-[14px] text-muted">
        What events do you run?
        <textarea name="about" required maxLength={600} rows={4} placeholder="Comedy nights twice a month at a 300-seat theater." className={`${FIELD} py-3`} />
      </label>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[14px] text-red-300">{error}</p>}
      <button disabled={busy} className="btn-grad h-[52px] w-full rounded-full text-[16px] font-semibold disabled:opacity-60" data-testid="start-organiser">
        {busy ? "One moment…" : "Create organiser account"}
      </button>
    </form>
  );
}
