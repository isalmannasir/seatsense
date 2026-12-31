"use client";

import { useState, useTransition } from "react";
import { TriangleAlert } from "lucide-react";
import { COVERS } from "@seatsense/core/pure";
import type { EventEdit } from "@seatsense/core";
import { Cover } from "@/components/cover";
import { cancelEventAction, updateEventAction, type EditState } from "./actions";

const field = "h-11 w-full rounded-xl [color-scheme:dark] border border-line-2 bg-panel-2 px-3 text-[15px] outline-none placeholder:text-dim focus:border-brand/60";

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-[13.5px] text-muted">
      {text}
      {children}
    </label>
  );
}

function Notice({ state }: { state: EditState }) {
  if (state.error) return <p role="alert" className="rounded-xl border border-[#5b1636] bg-[#3a0e27] px-3.5 py-2.5 text-[14px]">{state.error}</p>;
  if (state.saved) return <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-[14px]" data-testid="saved">{state.saved}</p>;
  return null;
}

type Props = { eventId: string; city: string; categories: string[]; sold: number; paidOrders: number; initial: EventEdit; tierColors: string[] };

export function EditForm({ eventId, city, categories, sold, paidOrders, initial, tierColors }: Props) {
  const [cover, setCover] = useState(initial.cover);
  const [state, setState] = useState<EditState>({});
  const [cancelState, setCancelState] = useState<EditState>({});
  const [busy, start] = useTransition();
  const [cancelling, startCancel] = useTransition();

  // onSubmit rather than a form action: React resets a form after an action runs, which would wipe what the organiser typed.
  function save(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    const s = (k: string) => String(fd.get(k) ?? "");
    const input: EventEdit = {
      title: s("title"), category: s("category"), description: s("description"), tags: s("tags").split(","), date: s("date"), time: s("time"),
      doorsMinutesBefore: Number(s("doors")), gate: s("gate"), cover,
      tiers: initial.tiers.map((t) => ({ id: t.id, name: s(`tier-name-${t.id}`), price: Math.round(Number(s(`tier-price-${t.id}`)) * 100) })),
    };
    start(async () => setState(await updateEventAction(eventId, input)));
  }

  function cancel(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    startCancel(async () => setCancelState((await cancelEventAction(eventId, String(fd.get("reason") ?? ""), String(fd.get("confirm") ?? ""))) ?? {}));
  }

  return (
    <div className="mt-8 grid gap-6">
      <form onSubmit={save} className="grid gap-6">
        <section className="grid gap-4 rounded-[24px] border border-line bg-panel p-6">
          <h2 className="text-[19px] font-semibold">The event</h2>
          <Label text="Title"><input name="title" required defaultValue={initial.title} maxLength={100} className={field} /></Label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Label text="Category">
              <select name="category" defaultValue={initial.category} className={field}>{categories.map((c) => <option key={c}>{c}</option>)}</select>
            </Label>
            <Label text="Tags (comma separated)"><input name="tags" defaultValue={initial.tags.join(", ")} className={field} /></Label>
          </div>
          <Label text="Description">
            <textarea name="description" rows={3} maxLength={1000} defaultValue={initial.description} className={`${field} h-auto py-2.5`} />
          </Label>
          <div className="grid gap-4 sm:grid-cols-4">
            <Label text={`Date (${city} time)`}><input required type="date" name="date" defaultValue={initial.date} className={field} /></Label>
            <Label text="Starts"><input required type="time" name="time" defaultValue={initial.time} className={field} /></Label>
            <Label text="Doors open">
              <select name="doors" defaultValue={String(initial.doorsMinutesBefore)} className={field}>
                {[...new Set([0, 30, 60, 90, 120, initial.doorsMinutesBefore])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m === 0 ? "At start" : `${m} min before`}</option>)}
              </select>
            </Label>
            <Label text="Gate"><input name="gate" defaultValue={initial.gate} maxLength={20} className={field} /></Label>
          </div>
          <div>
            <p className="text-[13.5px] text-muted">Cover</p>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {COVERS.map((c) => (
                <button key={c} type="button" onClick={() => setCover(c)} aria-label={`Cover ${c}`} aria-pressed={cover === c} className={`overflow-hidden rounded-[14px] ring-2 ${cover === c ? "ring-brand" : "ring-transparent"}`}>
                  <Cover cover={c} className="h-[54px] w-[86px]" iconClass="-right-1 -top-1 size-[44px]" />
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-4 rounded-[24px] border border-line bg-panel p-6">
          <div>
            <h2 className="text-[19px] font-semibold">Prices</h2>
            <p className="mt-1 text-[13.5px] text-muted">
              New prices apply to seats not yet sold. {sold > 0 ? `${sold.toLocaleString("en-US")} sold tickets keep the price fans paid, and the seat layout is fixed.` : "The seat layout is fixed once the event is published."}
            </p>
          </div>
          {initial.tiers.map((t, i) => (
            <div key={t.id} className="grid items-end gap-3 sm:grid-cols-[22px_1fr_160px]" data-testid="edit-tier">
              <span className="mb-3.5 size-[18px] rounded-[5px]" style={{ background: tierColors[i] }} />
              <Label text="Block name"><input name={`tier-name-${t.id}`} defaultValue={t.name} maxLength={30} className={field} /></Label>
              <Label text="Price ($)"><input name={`tier-price-${t.id}`} type="number" min={0} max={10000} step="0.01" defaultValue={(t.price / 100).toFixed(2).replace(/\.00$/, "")} className={field} /></Label>
            </div>
          ))}
        </section>

        <div className="flex flex-wrap items-center gap-4">
          <button disabled={busy} className="btn-grad flex h-[52px] items-center justify-center rounded-full px-8 text-[16px] font-semibold disabled:opacity-60" data-testid="save-event">
            {busy ? "Saving…" : "Save changes"}
          </button>
          <p className="text-[13.5px] text-muted">Changes to the time, gate or name are emailed to fans who hold tickets.</p>
        </div>
        <Notice state={state} />
      </form>

      <form onSubmit={cancel} className="grid gap-4 rounded-[24px] border border-red-500/25 bg-red-500/[0.06] p-6">
        <div className="flex items-start gap-3">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-red-400" strokeWidth={1.75} />
          <div>
            <h2 className="text-[19px] font-semibold">Cancel this event</h2>
            <p className="mt-1 text-[14px] text-muted">
              Sales stop at once and tickets stop working at the gate. {paidOrders > 0 ? `${paidOrders.toLocaleString("en-US")} paid or part-paid orders are marked for a full refund, and their buyers get an email with your message.` : "No one has paid yet."} This can't be undone.
            </p>
          </div>
        </div>
        <Label text="Message to fans"><textarea name="reason" required rows={2} maxLength={300} placeholder="The artist is unwell. We're sorry, and every ticket will be refunded." className={`${field} h-auto py-2.5`} /></Label>
        <div className="grid items-end gap-3 sm:grid-cols-[220px_auto]">
          <Label text="Type CANCEL to confirm"><input name="confirm" autoComplete="off" className={field} /></Label>
          <button disabled={cancelling} className="h-11 rounded-full border border-red-500/50 bg-red-500/15 px-6 text-[15px] font-semibold text-red-200 hover:bg-red-500/25 disabled:opacity-60 sm:justify-self-start" data-testid="cancel-event">
            {cancelling ? "Cancelling…" : "Cancel event"}
          </button>
        </div>
        <Notice state={cancelState} />
      </form>
    </div>
  );
}
