"use client";

import { useMemo, useState, useTransition } from "react";
import { Minus, Plus } from "lucide-react";
import { COVERS, rowLetter, TIER_COLORS, type VenueLayout } from "@seatsense/core/pure";
import { Cover } from "@/components/cover";
import { createEventAction } from "./actions";

export type VenueOption = { id: string; name: string; layout: VenueLayout };
type Tier = { name: string; price: string; rows: number };

const field = "h-11 w-full rounded-xl [color-scheme:dark] border border-line-2 bg-panel-2 px-3 text-[15px] outline-none placeholder:text-dim focus:border-brand/60";
const NEW = "__new";

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-[13.5px] text-muted">
      {text}
      {children}
    </label>
  );
}

function Stepper({ value, set, min, max, label }: { value: number; set: (n: number) => void; min: number; max: number; label: string }) {
  return (
    <div className="flex h-11 items-center justify-between rounded-xl border border-line-2 bg-panel-2 px-1.5" aria-label={label}>
      <button type="button" aria-label={`Fewer ${label}`} onClick={() => set(Math.max(min, value - 1))} className="grid size-8 place-items-center rounded-lg hover:bg-white/5"><Minus className="size-4" /></button>
      <span className="tabular-nums text-[15px] text-white" data-testid={`stepper-${label}`}>{value}</span>
      <button type="button" aria-label={`More ${label}`} onClick={() => set(Math.min(max, value + 1))} className="grid size-8 place-items-center rounded-lg hover:bg-white/5"><Plus className="size-4" /></button>
    </div>
  );
}

/** Splits the venue's rows across the blocks, front to back: the first block gets the front rows. */
function rowRanges(tiers: Tier[], total: number) {
  let from = 0;
  return tiers.map((t, i) => {
    const rows = i === tiers.length - 1 ? Math.max(0, total - from) : Math.min(t.rows, Math.max(0, total - from));
    const r = { fromRow: from, toRow: from + rows - 1 };
    from += rows;
    return r;
  });
}

export function EventForm({ venues, categories }: { venues: VenueOption[]; categories: string[] }) {
  const [venueId, setVenueId] = useState(venues[0]?.id ?? NEW);
  const [newVenue, setNewVenue] = useState({ name: "", address: "", rows: 10, left: 5, center: 10, right: 5 });
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(categories[0]!);
  const [cover, setCover] = useState<string>("mic");
  const [tiers, setTiers] = useState<Tier[]>([
    { name: "VIP", price: "90", rows: 3 },
    { name: "Gold", price: "45", rows: 7 },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const layout: VenueLayout = useMemo(
    () =>
      venueId === NEW
        ? { rows: newVenue.rows, sections: [{ name: "Left", seats: newVenue.left }, { name: "Center", seats: newVenue.center }, { name: "Right", seats: newVenue.right }].filter((s) => s.seats > 0) }
        : venues.find((v) => v.id === venueId)!.layout,
    [venueId, newVenue, venues],
  );
  const ranges = rowRanges(tiers, layout.rows);
  const tierOfRow = (r: number) => ranges.findIndex((x) => r >= x.fromRow && r <= x.toRow);
  const seatCount = layout.rows * layout.sections.reduce((a, s) => a + s.seats, 0);

  function submit(form: FormData) {
    setError(null);
    const empty = ranges.findIndex((r) => r.toRow < r.fromRow);
    if (empty !== -1) return setError(`${tiers[empty]!.name || "A price block"} has no rows left. Remove it or give it rows.`);
    start(async () => {
      const res = await createEventAction({
        title,
        category,
        cover,
        description: String(form.get("description") ?? ""),
        tags: String(form.get("tags") ?? "").split(","),
        date: String(form.get("date") ?? ""),
        time: String(form.get("time") ?? ""),
        doorsMinutesBefore: Number(form.get("doors") ?? 60),
        gate: String(form.get("gate") ?? ""),
        venueId: venueId === NEW ? null : venueId,
        newVenue: venueId === NEW ? { name: newVenue.name, address: newVenue.address, layout } : undefined,
        tiers: tiers.map((t, i) => ({ name: t.name, price: Math.round(parseFloat(t.price || "0") * 100), ...ranges[i]! })),
      });
      if (res?.error) setError(res.error);
    });
  }

  return (
    <form action={submit} className="mt-8 grid gap-6 lg:grid-cols-[1fr_520px]">
      <div className="grid content-start gap-6">
        <section className="grid gap-4 rounded-[24px] border border-line bg-panel p-6">
          <h2 className="text-[19px] font-semibold">The event</h2>
          <Label text="Title">
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sufi Nights Live" className={field} maxLength={100} />
          </Label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Label text="Category">
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
                {categories.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Label>
            <Label text="Tags fans might search for (comma separated)">
              <input name="tags" placeholder="sufi, qawwali, outdoors" className={field} />
            </Label>
          </div>
          <Label text="Description">
            <textarea name="description" rows={3} maxLength={1000} placeholder="An evening of sufi and qawwali under the lights." className={`${field} h-auto py-2.5`} />
          </Label>
          <div className="grid gap-4 sm:grid-cols-4">
            <Label text="Date"><input required type="date" name="date" className={field} /></Label>
            <Label text="Starts"><input required type="time" name="time" defaultValue="20:00" className={field} /></Label>
            <Label text="Doors open">
              <select name="doors" defaultValue="60" className={field}>
                {[0, 30, 60, 90, 120].map((m) => <option key={m} value={m}>{m === 0 ? "At start" : `${m} min before`}</option>)}
              </select>
            </Label>
            <Label text="Gate"><input name="gate" defaultValue="3" maxLength={20} className={field} /></Label>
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
          <h2 className="text-[19px] font-semibold">Venue</h2>
          <Label text="Venue">
            <select value={venueId} onChange={(e) => setVenueId(e.target.value)} className={field} aria-label="Venue">
              {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              <option value={NEW}>Add a new venue…</option>
            </select>
          </Label>
          {venueId === NEW && (
            <div className="grid gap-4">
              <Label text="Venue name">
                <input required value={newVenue.name} onChange={(e) => setNewVenue({ ...newVenue, name: e.target.value })} placeholder="Harbor Hall" className={field} maxLength={80} />
              </Label>
              <Label text="Street address (helps fans and Google find it)">
                <input value={newVenue.address} onChange={(e) => setNewVenue({ ...newVenue, address: e.target.value })} placeholder="120 Harbor St, New York, NY 10004" className={field} maxLength={160} />
              </Label>
              <div className="grid gap-4 sm:grid-cols-4">
                <Label text="Rows"><Stepper label="rows" value={newVenue.rows} min={1} max={40} set={(rows) => setNewVenue({ ...newVenue, rows })} /></Label>
                <Label text="Left block seats"><Stepper label="left seats" value={newVenue.left} min={0} max={40} set={(left) => setNewVenue({ ...newVenue, left })} /></Label>
                <Label text="Center block seats"><Stepper label="center seats" value={newVenue.center} min={1} max={40} set={(center) => setNewVenue({ ...newVenue, center })} /></Label>
                <Label text="Right block seats"><Stepper label="right seats" value={newVenue.right} min={0} max={40} set={(right) => setNewVenue({ ...newVenue, right })} /></Label>
              </div>
            </div>
          )}
        </section>

        <section className="grid gap-4 rounded-[24px] border border-line bg-panel p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[19px] font-semibold">Price blocks</h2>
            {tiers.length < 4 && (
              <button type="button" onClick={() => setTiers([...tiers, { name: "", price: "", rows: 2 }])} className="flex items-center gap-1.5 text-[14px] font-semibold text-muted hover:text-white">
                <Plus className="size-4" /> Add block
              </button>
            )}
          </div>
          <p className="-mt-2 text-[13.5px] text-muted">Front rows first. The last block takes every row that&rsquo;s left.</p>
          {tiers.map((t, i) => {
            const r = ranges[i]!;
            const last = i === tiers.length - 1;
            return (
              <div key={i} className="grid items-end gap-3 sm:grid-cols-[22px_1fr_140px_150px_32px]" data-testid="tier">
                <span className="mb-3 size-[18px] rounded-[5px]" style={{ background: TIER_COLORS[i] }} />
                <Label text="Name"><input required value={t.name} onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Gold" className={field} maxLength={30} /></Label>
                <Label text="Price ($)"><input required inputMode="decimal" value={t.price} onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, price: e.target.value.replace(/[^\d.]/g, "") } : x)))} placeholder="45" className={field} /></Label>
                {last ? (
                  <p className="mb-3 text-[14px] text-muted">{r.toRow >= r.fromRow ? `Rows ${rowLetter(r.fromRow)}–${rowLetter(r.toRow)}` : "No rows left"}</p>
                ) : (
                  <Label text={`Rows ${rowLetter(r.fromRow)}–${rowLetter(Math.max(r.fromRow, r.toRow))}`}>
                    <Stepper label={`rows in ${t.name || `block ${i + 1}`}`} value={t.rows} min={1} max={40} set={(rows) => setTiers(tiers.map((x, j) => (j === i ? { ...x, rows } : x)))} />
                  </Label>
                )}
                {tiers.length > 1 ? (
                  <button type="button" aria-label={`Remove ${t.name || "block"}`} onClick={() => setTiers(tiers.filter((_, j) => j !== i))} className="mb-1.5 grid size-8 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-white"><Minus className="size-4" /></button>
                ) : <span />}
              </div>
            );
          })}
        </section>
      </div>

      <aside className="lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-[24px] border border-line bg-panel p-6">
          <Cover cover={cover} className="h-[120px] rounded-[18px]" iconClass="-right-2 -top-2 size-[100px]" />
          <p className="mt-4 text-[20px] font-semibold">{title || "Your event"}</p>
          <p className="text-[13.5px] text-muted">{seatCount.toLocaleString("en-US")} seats · {category}</p>
          <div className="mt-5 rounded-[18px] border border-line bg-bg/60 p-4" aria-label="Seat map preview">
            <div className="mx-auto mb-3 h-5 w-2/3 rounded-b-[14px] bg-[#2a1630] text-center text-[10px] font-semibold leading-5 tracking-[0.2em] text-[#d7b8e8]">STAGE</div>
            <div className="flex justify-center gap-2.5">
              {layout.sections.map((s) => (
                <div key={s.name} className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${s.seats}, minmax(0, 1fr))` }}>
                  {Array.from({ length: layout.rows * s.seats }, (_, k) => {
                    const ti = tierOfRow(Math.floor(k / s.seats));
                    return <span key={k} className="size-[9px] rounded-[2px]" style={{ background: ti === -1 ? "#292532" : TIER_COLORS[ti] }} />;
                  })}
                </div>
              ))}
            </div>
          </div>
          <ul className="mt-4 grid gap-1.5 text-[14px]">
            {tiers.map((t, i) => (
              <li key={i} className="flex items-center justify-between">
                <span className="flex items-center gap-2"><span className="size-3 rounded-[3px]" style={{ background: TIER_COLORS[i] }} />{t.name || `Block ${i + 1}`}</span>
                <span className="font-semibold">{t.price ? `$${t.price}` : "—"}</span>
              </li>
            ))}
          </ul>
          {error && <p role="alert" className="mt-4 rounded-xl border border-[#5b1636] bg-[#3a0e27] px-3.5 py-2.5 text-[14px]">{error}</p>}
          <button disabled={busy} className="btn-grad mt-5 flex h-[54px] w-full items-center justify-center rounded-full text-[17px] font-semibold disabled:opacity-60" data-testid="publish">
            {busy ? "Publishing…" : "Publish event"}
          </button>
        </div>
      </aside>
    </form>
  );
}
