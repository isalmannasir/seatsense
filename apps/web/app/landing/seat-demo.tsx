"use client";

import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { DEMO_HALL_PATTERN, fmtMoney, pickBest, priceFor, type MapSeat, type SeatMap } from "@seatsense/core/pure";

/** The hall from the design, with its sold seats, run through the same seat picker the app uses. */
function demoMap(): SeatMap {
  const widths = [5, 10, 5];
  const tiers = [
    { id: "vip", name: "VIP", price: 9000, color: "#7c3aed", accessNote: "Gate 3, lift to VIP" },
    { id: "gold", name: "Gold", price: 4500, color: "#4b3e64", accessNote: "Gate 3, lift to Gold" },
  ];
  const seats: MapSeat[] = [];
  DEMO_HALL_PATTERN.forEach((line, r) => {
    let column = 0;
    line.split(" ").forEach((block, sec) => {
      [...block].forEach((ch, c) => {
        const tier = r < 3 ? tiers[0]! : tiers[1]!;
        seats.push({ id: `${r}-${column + c}`, row: String.fromCharCode(65 + r), rowIndex: r, number: column + c + sec + 1, column: column + c, sectionPosition: sec, tierId: tier.id, price: tier.price, state: ch === "x" ? "sold" : "available" });
      });
      column += widths[sec]!;
    });
  });
  return {
    sections: [{ position: 0, name: "Left" }, { position: 1, name: "Center" }, { position: 2, name: "Right" }],
    rows: DEMO_HALL_PATTERN.map((_, r) => String.fromCharCode(65 + r)),
    tiers,
    seats,
    exits: [
      { name: "Gate 3", rowIndex: 19, column: 9.5, stepFree: true },
      { name: "Gate 4", rowIndex: 19, column: -2, stepFree: false },
      { name: "Gate 5", rowIndex: 19, column: 21, stepFree: false },
    ],
    rowDepthM: 2,
    seatWidthM: 1,
    myHold: null,
  };
}

const GROUPS = [2, 4, 6] as const;
const BUDGETS = [{ label: "Any budget", value: undefined }, { label: "Under $50", value: 5000 }, { label: "Under $100", value: 10000 }] as const;

export function SeatDemo() {
  const map = useMemo(demoMap, []);
  const [group, setGroup] = useState<number>(4);
  const [budget, setBudget] = useState<number | undefined>(5000);
  const pick = useMemo(() => pickBest(map, group, budget), [map, group, budget]);
  const chosen = new Set(pick?.seatIds ?? []);
  const price = pick ? priceFor(pick.seatIds.map((id) => map.seats.find((s) => s.id === id)!.price)) : null;

  return (
    <div className="grid gap-6 rounded-[28px] border border-line bg-panel p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Group size">
          {GROUPS.map((g) => (
            <button key={g} onClick={() => setGroup(g)} aria-pressed={group === g} className={`h-10 rounded-full px-4 text-[14.5px] font-semibold transition ${group === g ? "bg-white text-[#0f0b17]" : "border border-line-2 bg-panel-2 text-muted hover:text-white"}`}>
              {g} people
            </button>
          ))}
          <span className="mx-1 hidden w-px self-stretch bg-line sm:block" />
          {BUDGETS.map((b) => (
            <button key={b.label} onClick={() => setBudget(b.value)} aria-pressed={budget === b.value} className={`h-10 rounded-full px-4 text-[14.5px] font-semibold transition ${budget === b.value ? "bg-white text-[#0f0b17]" : "border border-line-2 bg-panel-2 text-muted hover:text-white"}`}>
              {b.label}
            </button>
          ))}
        </div>
        <div className="mt-6 overflow-x-auto rounded-[22px] border border-line bg-bg/60 px-2 pb-5 pt-0 sm:px-4" aria-label="Sample seat map">
          <div className="mx-auto mb-5 h-8 w-2/3 rounded-b-[18px] bg-[#2a1630] text-center text-[11px] font-semibold leading-8 tracking-[0.25em] text-[#d7b8e8]">STAGE</div>
          <div className="mx-auto grid w-max gap-[3px] sm:gap-[6px]">
            {map.rows.map((row, r) => (
              <div key={row} className="flex items-center gap-[3px] sm:gap-[6px]">
                <span className="w-3 text-[9px] text-dim sm:w-4 sm:text-[10.5px]">{row}</span>
                {[0, 1, 2].map((sec) => (
                  <div key={sec} className="flex gap-[3px] sm:gap-[5px] [&:not(:first-of-type)]:ml-2 sm:[&:not(:first-of-type)]:ml-3">
                    {map.seats.filter((s) => s.rowIndex === r && s.sectionPosition === sec).map((s) => (
                      <span
                        key={s.id}
                        data-demo-seat={`${s.row}${s.number}`}
                        data-picked={chosen.has(s.id) || undefined}
                        className={`size-[9px] rounded-[2px] transition-colors duration-300 sm:size-[18px] sm:rounded-[4px] ${chosen.has(s.id) ? "bg-brand shadow-[0_0_14px_rgb(219_39_119/0.7)]" : s.state === "sold" ? "bg-[#292532]" : s.tierId === "vip" ? "bg-[#7c3aed]" : "bg-[#4b3e64]"}`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
          <span className="flex items-center gap-1.5"><i className="size-3 rounded-[3px] bg-[#7c3aed]" /> VIP · $90</span>
          <span className="flex items-center gap-1.5"><i className="size-3 rounded-[3px] bg-[#4b3e64]" /> Gold · $45</span>
          <span className="flex items-center gap-1.5"><i className="size-3 rounded-[3px] bg-[#292532]" /> Sold</span>
          <span className="flex items-center gap-1.5"><i className="size-3 rounded-[3px] bg-brand" /> Picked for you</span>
        </p>
      </div>

      <div className="flex flex-col">
        {pick ? (
          <>
            <div className="rounded-[20px] border border-[#4a122f] bg-[#3a0e27] p-5" aria-live="polite">
              <p className="flex items-center gap-2 text-[15px] font-semibold text-[#f472b6]"><Sparkles className="size-4" /> {pick.title}</p>
              <p className="mt-2 text-[14.5px] leading-relaxed" data-testid="demo-reason">{pick.reason}</p>
            </div>
            <dl className="mt-5 grid gap-3 text-[14.5px]">
              <div className="flex justify-between"><dt className="text-muted">{group} × {pick.tierName} · Row {pick.row}</dt><dd className="font-semibold">{fmtMoney(price!.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Booking fee</dt><dd>{fmtMoney(price!.fee)}</dd></div>
              {price!.discount > 0 && <div className="flex justify-between"><dt className="text-muted">Group discount</dt><dd>-{fmtMoney(price!.discount)}</dd></div>}
              <div className="flex items-baseline justify-between border-t border-line pt-3"><dt className="font-semibold">Total</dt><dd className="text-[28px] font-bold tracking-[-0.02em]">{fmtMoney(price!.total)}</dd></div>
            </dl>
          </>
        ) : (
          <p className="rounded-[20px] border border-line bg-panel-2 p-5 text-[14.5px] text-muted" aria-live="polite">No {group} seats sit together in this hall within that budget. Try a smaller group or a bigger budget.</p>
        )}
        <p className="mt-auto pt-5 text-[12.5px] text-dim">The real seat picker running on a sample hall. Nothing is booked.</p>
      </div>
    </div>
  );
}
