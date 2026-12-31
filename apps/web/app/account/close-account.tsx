"use client";

import { useState, useTransition } from "react";
import { closeAccountAction } from "./actions";

export function CloseAccount({ blocker }: { blocker: string | null }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  if (blocker) return <p className="text-[14px] text-muted" data-testid="close-blocker">{blocker}</p>;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-[14.5px] font-semibold text-red-300 hover:text-red-200" data-testid="close-open">
        Close my account
      </button>
    );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => setError((await closeAccountAction(String(f.get("password") ?? ""), String(f.get("confirm") ?? ""))).error ?? null));
      }}
    >
      <p className="text-[14px] text-muted">This signs you out everywhere and removes your name, email and phone. Past orders stay with the organiser without your details. It can&apos;t be undone.</p>
      <label className="block text-[13.5px] text-muted">
        Your password
        <input name="password" type="password" required autoComplete="current-password" className="mt-1.5 h-12 w-full rounded-2xl border border-line-2 bg-panel-2 px-4 text-[16px] text-white outline-none focus:border-brand/60" />
      </label>
      <label className="block text-[13.5px] text-muted">
        Type CLOSE to confirm
        <input name="confirm" required className="mt-1.5 h-12 w-full rounded-2xl border border-line-2 bg-panel-2 px-4 text-[16px] text-white outline-none focus:border-brand/60" />
      </label>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[14px] text-red-300">{error}</p>}
      <button disabled={busy} className="h-11 rounded-full bg-red-500/90 px-5 text-[15px] font-semibold disabled:opacity-60" data-testid="close-account">
        {busy ? "Closing…" : "Close my account"}
      </button>
    </form>
  );
}
