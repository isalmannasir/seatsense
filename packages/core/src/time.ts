// All dates show in the launch city's time zone (APP_TIMEZONE, an IANA name), daylight saving included.
// Next inlines APP_TIMEZONE and APP_CURRENCY into client bundles (see apps/web/next.config.ts).
const env = (k: string) => (typeof process !== "undefined" ? process.env[k] : undefined);
export const APP_TIMEZONE = env("APP_TIMEZONE") || "America/New_York";
export const APP_CURRENCY = env("APP_CURRENCY") || "USD";

const DAY = 864e5;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const parts = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = parts.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    parts.set(tz, f);
  }
  return f;
}

/** A Date whose UTC fields read as wall-clock time in tz. */
function local(d: Date, tz = APP_TIMEZONE): Date {
  const p = Object.fromEntries(fmt(tz).formatToParts(d).map((x) => [x.type, x.value]));
  return new Date(Date.UTC(+p["year"]!, +p["month"]! - 1, +p["day"]!, +p["hour"]!, +p["minute"]!, +p["second"]!));
}

/** Minutes tz is ahead of UTC at instant d (negative in the Americas). */
export const offsetMinutes = (d: Date, tz = APP_TIMEZONE) => Math.round((local(d, tz).getTime() - Math.floor(d.getTime() / 1000) * 1000) / 6e4);

/** The instant at which the wall clock in tz reads y-m-d h:mi. */
function fromLocal(y: number, mo: number, d: number, h: number, mi: number, tz = APP_TIMEZONE): Date {
  const wall = Date.UTC(y, mo, d, h, mi);
  let t = wall - offsetMinutes(new Date(wall), tz) * 6e4;
  t = wall - offsetMinutes(new Date(t), tz) * 6e4; // second pass lands on the right side of a DST change
  return new Date(t);
}

/** "2027-01-16" + "20:00" read as wall-clock time in the launch city. Null if either isn't valid. */
export function parseLocal(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [y, mo, day, h, mi] = [+d[1]!, +d[2]! - 1, +d[3]!, +t[1]!, +t[2]!];
  if (mo > 11 || day < 1 || day > 31 || h > 23 || mi > 59) return null;
  const out = fromLocal(y, mo, day, h, mi);
  return local(out).getUTCDate() === day ? out : null; // rejects 31 Feb
}

/** The launch-city wall-clock date and time of d, as form values: { date: "2027-01-16", time: "20:00" }. */
export function localInputs(d: Date): { date: string; time: string } {
  const iso = local(d).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** Local midnight of the day containing d, as a real instant. */
export function startOfLocalDay(d: Date): Date {
  const l = local(d);
  return fromLocal(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate(), 0, 0);
}

/** Same local time n days later (calendar days, so a DST change doesn't shift it by an hour). */
export function addDays(d: Date, n: number): Date {
  const l = local(d);
  const shifted = new Date(l.getTime() + n * DAY);
  return fromLocal(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), shifted.getUTCHours(), shifted.getUTCMinutes());
}

export const localWeekday = (d: Date) => local(d).getUTCDay();

/** Local wall-clock time on the day of `day`, as an instant. */
export function atLocal(day: Date, hour: number, minute = 0): Date {
  const l = local(day);
  return fromLocal(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate(), hour, minute);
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

/**
 * Money is stored in minor units (cents). "$45", "$178.20".
 * Whole amounts drop the cents, as on the designs.
 */
export function fmtMoney(cents: number, currency = APP_CURRENCY): string {
  const v = Math.round(cents) / 100;
  const whole = Number.isInteger(v);
  return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(v);
}
