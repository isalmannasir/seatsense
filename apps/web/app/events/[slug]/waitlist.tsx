"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { BellRing } from "lucide-react";
import { joinWaitlistAction, leaveWaitlistAction } from "./actions";

/** Shown when there aren't enough seats together for the group. */
export function WaitlistPanel({ eventId, slug, group, soldOut, signedIn, joined }: { eventId: string; slug: string; group: number; soldOut: boolean; signedIn: boolean; joined: number | null }) {
  const [on, setOn] = useState(joined);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <section className="mx-auto mb-10 max-w-[1600px] px-6 lg:px-[62px]" data-testid="waitlist">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-line bg-panel px-6 py-5">
        <div className="flex items-start gap-3">
          <BellRing className="mt-0.5 size-5 shrink-0 text-[#f472b6]" strokeWidth={1.75} />
          <div>
            <p className="text-[16px] font-semibold">{soldOut ? "Sold out" : `No ${group} seats together right now`}</p>
            <p className="text-[14px] text-muted">
              {on ? `You're on the waitlist for ${on}. We'll email you once if seats come back; they go to whoever holds them first.` : "Join the waitlist and we'll email you if seats come back, for example when someone else's hold runs out."}
            </p>
            {error && <p role="alert" className="mt-1 text-[13.5px] text-red-300">{error}</p>}
          </div>
        </div>
        {!signedIn ? (
          <Link href={`/signin?next=${encodeURIComponent(`/events/${slug}?group=${group}`)}`} className="btn-grad flex h-11 items-center rounded-full px-5 text-[15px] font-semibold">Sign in to join</Link>
        ) : on ? (
          <button type="button" disabled={busy} onClick={() => start(async () => (await leaveWaitlistAction(eventId), setOn(null)))} className="h-11 rounded-full border border-line-2 px-5 text-[15px] font-semibold text-muted hover:text-white" data-testid="waitlist-leave">
            Leave waitlist
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => start(async () => { const r = await joinWaitlistAction(eventId, group); setError(r.error ?? null); if (!r.error) setOn(group); })}
            className="btn-grad h-11 rounded-full px-5 text-[15px] font-semibold disabled:opacity-60"
            data-testid="waitlist-join"
          >
            Join the waitlist for {group}
          </button>
        )}
      </div>
    </section>
  );
}
