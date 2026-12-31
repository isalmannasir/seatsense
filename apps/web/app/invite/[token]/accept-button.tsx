"use client";

import { useState, useTransition } from "react";
import { acceptInviteAction } from "./actions";

export function AcceptButton({ token }: { token: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[14px] text-red-300">{error}</p>}
      <button disabled={busy} onClick={() => start(async () => setError((await acceptInviteAction(token)).error ?? null))} className="btn-grad h-[52px] w-full rounded-full text-[16px] font-semibold disabled:opacity-60" data-testid="accept-invite">
        {busy ? "Joining…" : "Accept and join"}
      </button>
    </>
  );
}
