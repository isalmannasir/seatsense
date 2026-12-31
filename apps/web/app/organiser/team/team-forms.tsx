"use client";

import { useState, useTransition } from "react";
import { inviteAction, removeAction, revokeAction, type TeamState } from "./actions";

export function InviteForm() {
  const [state, setState] = useState<TeamState>({});
  const [busy, start] = useTransition();
  return (
    <form
      className="panel space-y-3 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        start(async () => {
          const r = await inviteAction(String(f.get("email") ?? ""), String(f.get("role")) as "ADMIN" | "STAFF");
          setState(r);
          if (!r.error) form.reset();
        });
      }}
    >
      <h2 className="text-[17px] font-semibold">Invite someone</h2>
      <div className="flex flex-wrap gap-3">
        <label className="min-w-[240px] flex-1 text-[14px] text-muted">
          Email
          <input name="email" type="email" required className="mt-1.5 h-12 w-full rounded-2xl border border-line-2 bg-panel-2 px-4 text-[16px] text-white outline-none focus:border-brand/60" />
        </label>
        <label className="text-[14px] text-muted">
          Role
          <select name="role" defaultValue="STAFF" className="mt-1.5 block h-12 rounded-2xl border border-line-2 bg-panel-2 px-3 text-[16px] text-white">
            <option value="STAFF">Staff: sales and door check-in</option>
            <option value="ADMIN">Admin: everything, including refunds and the team</option>
          </select>
        </label>
      </div>
      {state.error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[14px] text-red-300">{state.error}</p>}
      {state.link && (
        <div role="status" className="rounded-xl bg-white/[0.04] px-3 py-2 text-[14px]" data-testid="invite-sent">
          {state.emailed ? `Invite emailed to ${state.email}.` : `Email isn't connected yet, so send ${state.email} this link yourself. It works once, for 7 days:`}
          {!state.emailed && <input readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} className="mt-2 h-10 w-full rounded-xl border border-line-2 bg-panel-2 px-3 text-[13.5px]" data-testid="invite-link" />}
        </div>
      )}
      <button disabled={busy} className="btn-grad h-11 rounded-full px-5 text-[15px] font-semibold disabled:opacity-60" data-testid="send-invite">
        {busy ? "Inviting…" : "Send invite"}
      </button>
    </form>
  );
}

export function RowAction({ kind, id, label }: { kind: "remove" | "revoke"; id: string; label: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <span className="flex items-center gap-2">
      {error && <span role="alert" className="text-[13px] text-red-300">{error}</span>}
      <button
        type="button"
        disabled={busy}
        onClick={() => start(async () => setError((await (kind === "remove" ? removeAction(id) : revokeAction(id))).error ?? null))}
        className="h-9 rounded-full border border-line-2 px-3.5 text-[13.5px] font-semibold text-muted hover:text-white disabled:opacity-60"
      >
        {label}
      </button>
    </span>
  );
}
