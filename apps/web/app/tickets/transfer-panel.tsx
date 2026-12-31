"use client";

import { useState, useTransition } from "react";
import { Send } from "lucide-react";
import { cancelSendAction, sendTicketAction, type TransferState } from "./actions";

type T = { id: string; seat: string; pending: { id: string; toEmail: string } | null };

/** Send one ticket to a friend's account. Their copy gets a new code and yours stops working. */
export function TransferPanel({ tickets }: { tickets: T[] }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<TransferState>({});
  const [busy, start] = useTransition();
  const free = tickets.filter((t) => !t.pending);
  const waiting = tickets.filter((t) => t.pending);
  return (
    <div className="-mt-3 space-y-2 px-1" data-testid="transfer-panel">
      {waiting.map((t) => (
        <p key={t.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.04] px-4 py-2.5 text-[13.5px]" data-testid="transfer-pending">
          <span>Seat {t.seat} sent to {t.pending!.toEmail}, waiting for them to accept.</span>
          <button type="button" disabled={busy} onClick={() => start(() => cancelSendAction(t.pending!.id))} className="shrink-0 font-semibold text-muted hover:text-white">Cancel</button>
        </p>
      ))}
      {free.length > 0 && !open && (
        <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 text-[14px] font-semibold text-muted hover:text-white" data-testid="transfer-open">
          <Send className="size-4" /> Send a ticket to a friend
        </button>
      )}
      {open && (
        <form
          className="panel space-y-3 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            start(async () => {
              const r = await sendTicketAction(String(f.get("ticket")), String(f.get("email") ?? ""));
              setState(r);
              if (!r.error) setOpen(false);
            });
          }}
        >
          <div className="flex flex-wrap gap-2">
            <label className="text-[13px] text-muted">
              Seat
              <select name="ticket" className="mt-1 block h-11 rounded-xl border border-line-2 bg-panel-2 px-3 text-[15px] text-white">
                {free.map((t) => <option key={t.id} value={t.id}>{t.seat}</option>)}
              </select>
            </label>
            <label className="min-w-[200px] flex-1 text-[13px] text-muted">
              Friend&rsquo;s email
              <input name="email" type="email" required className="mt-1 h-11 w-full rounded-xl border border-line-2 bg-panel-2 px-3 text-[15px] text-white outline-none focus:border-brand/60" />
            </label>
          </div>
          <p className="text-[12.5px] text-dim">When they accept, the ticket gets a new code and this one stops working.</p>
          {state.error && <p role="alert" className="text-[13.5px] text-red-300">{state.error}</p>}
          <button disabled={busy} className="btn-grad h-11 rounded-full px-5 text-[14.5px] font-semibold disabled:opacity-60" data-testid="transfer-send">
            {busy ? "Sending…" : "Send ticket"}
          </button>
        </form>
      )}
      {state.link && !state.error && (
        <div role="status" className="rounded-2xl bg-white/[0.04] px-4 py-2.5 text-[13.5px]" data-testid="transfer-sent">
          {state.emailed ? `Sent. We emailed ${state.email} a link to accept it.` : `Email isn't connected yet, so send ${state.email} this link yourself:`}
          {!state.emailed && <input readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} className="mt-2 h-9 w-full rounded-lg border border-line-2 bg-panel-2 px-2 text-[12.5px]" />}
        </div>
      )}
    </div>
  );
}
