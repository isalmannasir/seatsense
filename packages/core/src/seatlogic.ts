import { fmtMoney } from "./time";

export const HOLD_MINUTES = 10;
export const BOOKING_FEE_RATE = 0.04;
export const GROUP_DISCOUNT_RATE = 0.05;
export const GROUP_DISCOUNT_MIN = 4;

export type SeatState = "available" | "sold" | "held" | "mine";
export type MapSeat = {
  id: string; // EventSeat id
  row: string;
  rowIndex: number;
  number: number;
  column: number;
  sectionPosition: number;
  tierId: string;
  price: number;
  state: SeatState;
};
export type MapTier = { id: string; name: string; price: number; color: string; accessNote: string | null };
export type MapExit = { name: string; rowIndex: number; column: number; stepFree: boolean };
export type SeatMap = {
  sections: { position: number; name: string }[];
  rows: string[];
  tiers: MapTier[];
  seats: MapSeat[];
  exits: MapExit[];
  rowDepthM: number;
  seatWidthM: number;
  myHold: { id: string; expiresAt: string; seatIds: string[] } | null;
};

/** Longest run of adjacent available seats in one row and section (used by search ranking). */
export function maxTogether(seats: Pick<MapSeat, "row" | "sectionPosition" | "number" | "state">[]): number {
  const groups = new Map<string, number[]>();
  for (const s of seats) {
    if (s.state !== "available") continue;
    const k = `${s.row}|${s.sectionPosition}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(s.number);
  }
  let best = 0;
  for (const nums of groups.values()) {
    nums.sort((a, b) => a - b);
    let run = 0;
    for (let i = 0; i < nums.length; i++) {
      run = i > 0 && nums[i] === nums[i - 1]! + 1 ? run + 1 : 1;
      best = Math.max(best, run);
    }
  }
  return best;
}

export type SeatPick = {
  seatIds: string[];
  row: string;
  numbers: number[];
  sectionName: string;
  tierName: string;
  price: number;
  exitMetres: number;
  exitName: string;
  title: string;
  reason: string;
  facts: { view: string; access: string; together: string };
};

const sectionLabel = (name: string) => `${name.toLowerCase()} block`;

function viewPhrase(rowScore: number, centre: boolean, front: boolean): string {
  if (front && centre) return "right up close to the stage";
  if (centre && rowScore > 0.7) return "clear view of the stage";
  if (centre) return "straight-on view of the stage";
  return "angled view of the stage";
}

function nearestExit(map: SeatMap, rowIndex: number, column: number, stepFree = false) {
  let best: { name: string; m: number } = { name: "", m: Infinity };
  for (const x of map.exits) {
    if (stepFree && !x.stepFree) continue;
    const m = Math.hypot((x.rowIndex - rowIndex) * map.rowDepthM, (x.column - column) * map.seatWidthM);
    if (m < best.m) best = { name: x.name, m };
  }
  const metres = Number.isFinite(best.m) ? best.m : 0;
  // Fans in the US read distances in feet; rounded to the nearest 10 ft so it doesn't look falsely exact.
  return { name: best.name, metres: Math.max(5, Math.round(metres / 5) * 5), feet: metres ? Math.max(10, Math.round((metres * 3.281) / 10) * 10) : 0 };
}

/**
 * Picks the best seats that sit together for the group (spec F2). Scores come from rules
 * (row depth, how central, exit distance, budget) and the explanation is built from those same scores.
 */
export function pickBest(map: SeatMap, groupSize: number, budgetPerPerson?: number): SeatPick | null {
  const n = Math.max(1, Math.min(10, groupSize));
  const rowsCount = map.rows.length;
  const columns = map.seats.map((s) => s.column);
  const centreCol = (Math.min(...columns) + Math.max(...columns)) / 2;
  const halfWidth = Math.max(1, (Math.max(...columns) - Math.min(...columns)) / 2);
  const idealRow = 0.45 * (rowsCount - 1);
  const centreSection = Math.round((map.sections.length - 1) / 2);

  const byRowSection = new Map<string, MapSeat[]>();
  for (const s of map.seats) {
    const k = `${s.rowIndex}|${s.sectionPosition}`;
    (byRowSection.get(k) ?? byRowSection.set(k, []).get(k)!).push(s);
  }

  type Cand = { seats: MapSeat[]; score: number; rowScore: number };
  const cands: Cand[] = [];
  for (const list of byRowSection.values()) {
    list.sort((a, b) => a.number - b.number);
    for (let i = 0; i + n <= list.length; i++) {
      const win = list.slice(i, i + n);
      const ok = win.every((s, j) => (s.state === "available" || s.state === "mine") && s.tierId === win[0]!.tierId && (j === 0 || s.number === win[j - 1]!.number + 1));
      if (!ok) continue;
      const first = win[0]!;
      const rowScore = 1 - Math.min(1, Math.abs(first.rowIndex - idealRow) / rowsCount) * 2;
      const mid = (first.column + win[n - 1]!.column) / 2;
      const centre = 1 - Math.min(1, Math.abs(mid - centreCol) / halfWidth);
      const exit = nearestExit(map, first.rowIndex, mid);
      const exitScore = 1 - Math.min(1, exit.metres / 60);
      const within = budgetPerPerson === undefined || first.price <= budgetPerPerson;
      const score = 0.6 * rowScore + 0.3 * centre + 0.1 * exitScore + (within ? 1 : 0);
      cands.push({ seats: win, score, rowScore });
    }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.score - a.score);
  return describePick(map, cands[0]!.seats, budgetPerPerson);
}

/** Explains any selection (the AI pick or the fan's own clicks) from the same rule facts. */
export function describePick(map: SeatMap, seats: MapSeat[], budgetPerPerson?: number): SeatPick {
  const sorted = [...seats].sort((a, b) => a.rowIndex - b.rowIndex || a.number - b.number);
  const first = sorted[0]!;
  const n = sorted.length;
  const sameRow = sorted.every((s) => s.rowIndex === first.rowIndex && s.sectionPosition === first.sectionPosition);
  const adjacent = sameRow && sorted.every((s, j) => j === 0 || s.number === sorted[j - 1]!.number + 1);
  const tier = map.tiers.find((t) => t.id === first.tierId)!;
  const section = map.sections.find((s) => s.position === first.sectionPosition)!;
  const centreSection = Math.round((map.sections.length - 1) / 2);
  const isCentre = first.sectionPosition === centreSection;
  const rowsCount = map.rows.length;
  const rowScore = 1 - Math.min(1, Math.abs(first.rowIndex - 0.45 * (rowsCount - 1)) / rowsCount) * 2;
  const mid = (first.column + sorted[n - 1]!.column) / 2;
  const exit = nearestExit(map, first.rowIndex, mid);
  const stepFree = nearestExit(map, first.rowIndex, mid, true);
  const prices = sorted.map((s) => s.price);
  const maxPrice = Math.max(...prices);

  const parts: string[] = [];
  parts.push(adjacent ? (n > 1 ? "together" : "a single seat") : "split across seats");
  parts.push(viewPhrase(rowScore, isCentre, first.rowIndex <= 1));
  if (exit.name) parts.push(`${exit.feet}\u00a0ft from the nearest exit`); // no line break between number and unit
  let reason = `Row ${first.row}, ${sectionLabel(section.name)}: ${parts.join(", ")}.`;
  if (budgetPerPerson !== undefined) {
    reason += maxPrice <= budgetPerPerson ? ` Within your ${fmtMoney(budgetPerPerson)} per-person budget.` : ` Over your ${fmtMoney(budgetPerPerson)} per-person budget.`;
  }
  const numbers = sorted.map((s) => s.number);
  const range = adjacent && n > 1 ? `${numbers[0]}–${numbers[n - 1]}` : numbers.join(", ");
  return {
    seatIds: sorted.map((s) => s.id),
    row: first.row,
    numbers,
    sectionName: section.name,
    tierName: tier.name,
    price: first.price,
    exitMetres: exit.metres,
    exitName: exit.name,
    title: `Best seats for ${n}, picked for you`,
    reason,
    facts: {
      view: isCentre ? (rowScore > 0.7 ? "Clear, center-stage" : "Center-stage") : `Side view, ${section.name.toLowerCase()} block`,
      access: tier.accessNote ?? (stepFree.name ? `${stepFree.name}, step-free` : "Steps to your row"),
      together: adjacent ? (n === 1 ? "One seat" : `All ${n} seats side by side`) : `Seats ${range}, not side by side`,
    },
  };
}

export type Price = { subtotal: number; fee: number; discount: number; total: number };

export function priceFor(seatPrices: number[]): Price {
  const subtotal = seatPrices.reduce((a, b) => a + b, 0);
  const fee = Math.round(subtotal * BOOKING_FEE_RATE);
  const discount = seatPrices.length >= GROUP_DISCOUNT_MIN ? Math.round(subtotal * GROUP_DISCOUNT_RATE) : 0;
  return { subtotal, fee, discount, total: subtotal + fee - discount };
}

