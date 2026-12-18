// Pakistan has no daylight saving, so a fixed UTC+5 offset is exact for PKT.
export const TZ_OFFSET_MIN = 5 * 60;
const DAY = 864e5;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A Date whose UTC fields read as PKT wall-clock time. */
const local = (d: Date) => new Date(d.getTime() + TZ_OFFSET_MIN * 6e4);

/** Midnight PKT of the day containing d, as a real instant. */
export function startOfLocalDay(d: Date): Date {
  const l = local(d);
  return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()) - TZ_OFFSET_MIN * 6e4);
}

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
export const localWeekday = (d: Date) => local(d).getUTCDay();

/** PKT wall-clock time to an instant. */
export function atLocal(day: Date, hour: number, minute = 0): Date {
  return new Date(startOfLocalDay(day).getTime() + (hour * 60 + minute) * 6e4);
}

/** "Sat 20 Dec" */
export function fmtDay(d: Date): string {
  const l = local(d);
  return `${DAYS[l.getUTCDay()]} ${l.getUTCDate()} ${MONTHS[l.getUTCMonth()]}`;
}

/** "8 PM", "7:30 PM", "11 AM" */
export function fmtTime(d: Date): string {
  const l = local(d);
  const h = l.getUTCHours();
  const m = l.getUTCMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

/** "7:00 PM" (always with minutes, as on tickets) */
export function fmtClock(d: Date): string {
  const l = local(d);
  const h = l.getUTCHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(l.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "Rs 4,500" */
export const fmtRs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-US")}`;
