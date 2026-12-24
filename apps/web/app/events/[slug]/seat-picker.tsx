"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Accessibility, ArrowLeft, Eye, Sparkles, Users } from "lucide-react";
import { describePick, fmtMoney, priceFor, type MapSeat, type SeatMap } from "@seatsense/core/pure";
import { Cover } from "@/components/cover";
import { holdAction } from "./actions";

type Props = {
  event: { id: string; slug: string; title: string; cover: string; meta: string };
  map: SeatMap;
  aiPickIds: string[];
  group: number;
  budget?: number;
  score: number | null;
  signedIn: boolean;
  backHref: string;
};

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function SeatPicker({ event, map, aiPickIds, group, budget, score, signedIn, backHref }: Props) {
  const router = useRouter();
  const initial = map.myHold?.seatIds.length ? map.myHold.seatIds : aiPickIds;
  const [selected, setSelected] = useState<string[]>(initial);
  const [hold, setHold] = useState<{ id: string; expiresAt: number; seatIds: string[] } | null>(
    map.myHold ? { id: map.myHold.id, expiresAt: Date.parse(map.myHold.expiresAt), seatIds: map.myHold.seatIds } : null,
  );
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const byId = useMemo(() => new Map(map.seats.map((s) => [s.id, s])), [map.seats]);
  const tierById = useMemo(() => new Map(map.tiers.map((t) => [t.id, t])), [map.tiers]);
  const chosen = selected.map((id) => byId.get(id)).filter((s): s is MapSeat => !!s);
  const pick = chosen.length ? describePick(map, chosen, budget) : null;
  const isAiPick = sameSet(selected, aiPickIds);
  const price = priceFor(chosen.map((s) => s.price));
  const remaining = hold ? hold.expiresAt - now : 0;
  const holdLive = !!hold && remaining > 0 && sameSet(hold.seatIds, selected);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const placeHold = useCallback(
    (ids: string[]) => {
      if (!signedIn || ids.length === 0) return;
      startTransition(async () => {
        const res = await holdAction(event.id, ids);
        if (res.ok) {
          setHold({ id: res.holdId, expiresAt: Date.parse(res.expiresAt), seatIds: ids });
          setError(null);
        } else {
          setError(res.error);
          router.refresh();
        }
      });
    },
    [event.id, router, signedIn],
  );

  // Hold the pick while the fan decides (spec F2), and re-hold whenever the selection changes.
  useEffect(() => {
    if (!signedIn || selected.length === 0) return;
    if (hold && sameSet(hold.seatIds, selected) && hold.expiresAt > Date.now()) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => placeHold(selected), hold ? 450 : 0);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, signedIn]);

  function toggle(s: MapSeat) {
    if (s.state === "sold" || s.state === "held") return;
    setError(null);
    setSelected((cur) => (cur.includes(s.id) ? cur.filter((x) => x !== s.id) : cur.length >= 10 ? cur : [...cur, s.id]));
  }

  function onPrimary() {
    if (!signedIn) {
      router.push(`/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    if (holdLive) router.push(`/checkout/${hold!.id}`);
    else placeHold(selected);
  }

  const rows = map.rows;
  const sections = map.sections;
  const legend = [
    ...map.tiers.map((t) => ({ color: t.color, label: `${t.name} · ${t.price === 0 ? "Free" : fmtMoney(t.price)}` })),
    { color: "var(--color-seat-sold)", label: "Sold" },
    { color: "var(--color-brand)", label: "Your seats" },
  ];

  // Line items per tier, e.g. "4 × Gold · Row E, 11–14".
  const lines = map.tiers
    .map((t) => {
      const seats = chosen.filter((s) => s.tierId === t.id);
      if (!seats.length) return null;
      const label = pick && seats.length === chosen.length ? `Row ${pick.row}, ${rangeLabel(pick.numbers)}` : `${seats.length} seat${seats.length > 1 ? "s" : ""}`;
      return { key: t.id, text: `${seats.length} × ${t.name} · ${label}`, amount: seats.length * t.price };
    })
    .filter((x): x is { key: string; text: string; amount: number } => !!x);

  const timeLabel = holdLive ? mmss(remaining) : "10:00";
  const primaryLabel = !chosen.length ? "Pick seats on the map" : pending && !holdLive ? "Holding seats…" : `Hold seats · ${timeLabel}`;

  return (
    <main className="mx-auto grid max-w-[1600px] gap-7 px-6 pb-16 pt-[34px] lg:grid-cols-[minmax(0,1fr)_444px] lg:px-[54px]">
      <section className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <Link href={backHref} className="flex h-[42px] items-center gap-2 rounded-full border border-line-2 bg-panel-2 px-4 text-[15px] font-semibold hover:border-white/25">
            <ArrowLeft className="size-[18px]" strokeWidth={2} /> Back
          </Link>
          <h1 className="text-[28px] font-bold tracking-[-0.02em]">Choose your seats</h1>
          <ul className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-2 text-[14.5px] text-muted">
            {legend.map((l) => (
              <li key={l.label} className="flex items-center gap-2">
                <span className="size-[15px] rounded-[4px]" style={{ background: l.color }} /> {l.label}
              </li>
            ))}
          </ul>
        </div>

        <div className="panel relative mt-[22px] overflow-x-auto">
          <div className="mx-auto min-w-[860px] px-[60px] pb-[38px]">
            <div className="mx-auto flex h-[50px] w-[576px] items-center justify-center rounded-b-[44px] border border-t-0 border-[#5a2350] bg-gradient-to-b from-[#2a0f2e] to-[#3a1640] text-[14px] font-semibold tracking-[0.12em]">
              STAGE
            </div>
            <div className="mt-[46px] flex flex-col gap-[12px]" role="grid" aria-label="Seat map">
              {rows.map((row) => (
                <div key={row} role="row" className="flex items-center justify-center gap-[12px]">
                  <span className="w-4 text-center text-[13px] text-dim">{row}</span>
                  <div className="flex gap-[31px]">
                  {sections.map((sec) => (
                    <div key={sec.position} className="flex gap-[7.6px]">
                      {map.seats
                        .filter((s) => s.row === row && s.sectionPosition === sec.position)
                        .map((s) => {
                          const mine = selected.includes(s.id);
                          const tier = tierById.get(s.tierId)!;
                          const taken = s.state === "sold" || s.state === "held";
                          const bg = mine ? "var(--color-brand)" : taken ? "var(--color-seat-sold)" : tier.color;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              role="gridcell"
                              aria-label={`Row ${s.row} seat ${s.number}, ${tier.name}, ${taken ? "sold" : mine ? "selected" : fmtMoney(s.price)}`}
                              aria-pressed={mine}
                              disabled={taken}
                              data-seat={`${s.row}${s.number}`}
                              data-state={mine ? "mine" : taken ? "sold" : "available"}
                              onClick={() => toggle(s)}
                              className={`h-[28px] w-[30px] rounded-[7px] transition-[transform,box-shadow] ${taken ? "cursor-not-allowed" : "hover:-translate-y-px hover:ring-2 hover:ring-white/40"} ${mine ? "shadow-[0_0_18px_rgba(219,39,119,0.55)]" : ""}`}
                              style={{ background: bg }}
                            />
                          );
                        })}
                    </div>
                  ))}
                  </div>
                  <span className="w-4 text-center text-[13px] text-dim">{row}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {pick && (
          <div className="mt-[22px] grid gap-[18px] sm:grid-cols-3">
            <Fact icon={Eye} title={`View from Row ${pick.row}`} sub={pick.facts.view} />
            <Fact icon={Accessibility} title="Step-free access" sub={pick.facts.access} />
            <Fact icon={Users} title={chosen.length > 1 && pick.facts.together.startsWith("All") ? "Seated together" : "Your seats"} sub={pick.facts.together} />
          </div>
        )}
      </section>

      <aside className="panel h-fit p-[27px]">
        <Cover cover={event.cover} score={score} className="h-[156px] rounded-[18px]" iconClass="-right-3 -top-3 size-[118px]" />
        <h2 className="mt-[20px] text-[26px] font-semibold tracking-[-0.015em]">{event.title}</h2>
        <p className="mt-0.5 text-[15px] text-muted">{event.meta}</p>

        {pick && (
          <div className="mt-[18px] rounded-[18px] border border-[#4a122f] bg-[#3a0e27]/80 px-[14px] py-[13px]">
            <p className="flex items-center gap-2 text-[15px] font-semibold text-[#f472b6]">
              <Sparkles className="size-[18px]" strokeWidth={1.75} /> {isAiPick ? pick.title : `Your pick for ${chosen.length}`}
            </p>
            <p className="mt-[7px] text-[13px] leading-[1.5] tracking-[-0.02em] text-white/85" data-testid="pick-reason">
              {pick.reason}
            </p>
          </div>
        )}

        <dl className="mt-[20px] space-y-[14px] text-[15px]">
          {lines.map((l) => (
            <Row key={l.key} label={l.text} value={fmtMoney(l.amount)} strong />
          ))}
          {chosen.length > 0 && <Row label="Booking fee" value={fmtMoney(price.fee)} />}
          {price.discount > 0 && <Row label="Group discount" value={`-${fmtMoney(price.discount)}`} />}
        </dl>
        <div className="mt-[18px] flex items-center justify-between border-t border-line pt-[18px]">
          <span className="text-[17px] font-semibold">Total</span>
          <span className="text-[32px] font-bold tracking-[-0.02em]" data-testid="total">
            {fmtMoney(price.total)}
          </span>
        </div>

        {error && <p className="mt-4 rounded-xl bg-red-500/10 px-3 py-2 text-[13.5px] text-red-300">{error}</p>}
        {hold && !holdLive && sameSet(hold.seatIds, selected) && <p className="mt-4 text-[13.5px] text-amber-300">Your hold ran out. Hold the seats again to keep them.</p>}

        <button
          type="button"
          onClick={onPrimary}
          disabled={!chosen.length || pending}
          className="btn-grad mt-[22px] h-[58px] w-full rounded-full text-[18px] font-semibold tabular-nums transition-opacity disabled:opacity-60"
          data-testid="hold-button"
        >
          {primaryLabel}
        </button>
        <p className="mt-4 text-center text-[13.5px] text-muted">
          {holdLive ? "Seats held for you. Continue to pay, or split the bill with friends." : "Split the bill with friends after checkout"}
        </p>
      </aside>
    </main>
  );
}

function rangeLabel(nums: number[]) {
  const s = [...nums].sort((a, b) => a - b);
  const adjacent = s.every((n, i) => i === 0 || n === s[i - 1]! + 1);
  return adjacent && s.length > 1 ? `${s[0]}–${s[s.length - 1]}` : s.join(", ");
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted">{label}</dt>
      <dd className={strong ? "font-semibold" : ""}>{value}</dd>
    </div>
  );
}

function Fact({ icon: Icon, title, sub }: { icon: typeof Eye; title: string; sub: string }) {
  return (
    <div className="flex items-center gap-4 rounded-[24px] border border-line bg-panel-2 px-5 py-[21px]">
      <span className="grid size-[44px] shrink-0 place-items-center rounded-[14px] bg-[#3d0423] text-[#f472b6]">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <span>
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-[13.5px] text-muted">{sub}</span>
      </span>
    </div>
  );
}
