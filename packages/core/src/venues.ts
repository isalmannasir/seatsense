import { randomBytes } from "node:crypto";
import { db } from "./db";
import { CATEGORIES } from "./search";
import { parseLocal } from "./time";
import { COVERS, rowLetter, TIER_COLORS, type VenueLayout } from "./venue-shape";
export * from "./venue-shape";

export type ExitSpec = { name: string; rowIndex: number; column: number; stepFree?: boolean };


/** Exits at the back: a step-free gate behind the middle block, and one on each side. */
export function backExits(layout: VenueLayout): ExitSpec[] {
  const width = layout.sections.reduce((a, s) => a + s.seats, 0);
  return [
    { name: "Gate 3", rowIndex: layout.rows + 9, column: (width - 1) / 2, stepFree: true },
    { name: "Gate 4", rowIndex: layout.rows + 9, column: -2 },
    { name: "Gate 5", rowIndex: layout.rows + 9, column: width + 1 },
  ];
}

export class InvalidInputError extends Error {}
function fail(m: string): never {
  throw new InvalidInputError(m);
}

export function checkLayout(layout: VenueLayout) {
  if (!Number.isInteger(layout.rows) || layout.rows < 1 || layout.rows > 40) fail("Rows must be between 1 and 40.");
  if (layout.sections.length < 1 || layout.sections.length > 5) fail("Use 1 to 5 blocks.");
  for (const s of layout.sections) {
    if (!s.name.trim() || s.name.length > 30) fail("Every block needs a name.");
    if (!Number.isInteger(s.seats) || s.seats < 1 || s.seats > 40) fail(`${s.name}: seats per row must be between 1 and 40.`);
  }
  if (layout.rows * layout.sections.reduce((a, s) => a + s.seats, 0) > 5000) fail("Venues are limited to 5,000 seats for now.");
}

/** Seats are numbered left to right across the hall, skipping one number at each aisle (as on the design). */
export async function createVenue(organisationId: string, input: { name: string; city: string; address?: string; layout: VenueLayout; exits?: ExitSpec[] }) {
  const name = input.name.trim();
  if (!name || name.length > 80) fail("Give the venue a name.");
  checkLayout(input.layout);
  const exits = input.exits ?? backExits(input.layout);
  return db().$transaction(async (tx) => {
    const v = await tx.venue.create({ data: { organisationId, name, city: input.city.trim().slice(0, 60), address: input.address?.trim().slice(0, 160) || null, rowDepthM: 2, seatWidthM: 1 } });
    let column = 0;
    for (const [i, s] of input.layout.sections.entries()) {
      const sec = await tx.section.create({ data: { organisationId, venueId: v.id, name: s.name.trim(), position: i } });
      const data = [];
      for (let r = 0; r < input.layout.rows; r++) {
        for (let c = 0; c < s.seats; c++) data.push({ organisationId, sectionId: sec.id, row: rowLetter(r), rowIndex: r, number: column + c + i + 1, column: column + c });
      }
      await tx.seat.createMany({ data });
      column += s.seats;
    }
    await tx.exit.createMany({ data: exits.map((x) => ({ organisationId, venueId: v.id, stepFree: false, ...x })) });
    return v;
  });
}

export type NewEvent = {
  title: string;
  category: string;
  description: string;
  tags: string[];
  venueId: string;
  date: string; // "2027-01-16", in the launch city's time zone
  time: string; // "20:00"
  doorsMinutesBefore: number;
  gate: string;
  cover: string;
  /** Price blocks by row range, front to back. Every row must be in exactly one block. Prices in cents. */
  tiers: { name: string; price: number; fromRow: number; toRow: number; accessNote?: string }[];
};

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "event";

/** Creates an event on one of the organiser's venues and puts every seat on sale. */
export async function createEvent(organisationId: string, input: NewEvent, now = new Date()) {
  const title = input.title.trim();
  if (title.length < 3 || title.length > 100) fail("Give the event a title (3 to 100 characters).");
  if (!(CATEGORIES as readonly string[]).includes(input.category)) fail("Pick a category.");
  if (!(COVERS as readonly string[]).includes(input.cover)) fail("Pick a cover.");
  const startsAt = parseLocal(input.date, input.time) ?? fail("Enter a valid date and start time.");
  if (startsAt.getTime() <= now.getTime()) fail("The event must start in the future.");
  const doors = Math.round(input.doorsMinutesBefore);
  if (!(doors >= 0 && doors <= 360)) fail("Doors must open 0 to 6 hours before the start.");

  const venue = await db().venue.findFirst({ where: { id: input.venueId, organisationId } });
  if (!venue) fail("Pick one of your venues.");
  const rows = await db().seat.groupBy({ by: ["rowIndex"], where: { section: { venueId: input.venueId } } });
  const rowCount = rows.length;

  const tiers = input.tiers.map((t) => ({ ...t, name: t.name.trim() }));
  if (tiers.length < 1 || tiers.length > 4) fail("Use 1 to 4 price blocks.");
  const owner = new Array<number>(rowCount).fill(-1);
  for (const [i, t] of tiers.entries()) {
    if (!t.name || t.name.length > 30) fail("Every price block needs a name.");
    if (!Number.isInteger(t.price) || t.price < 0 || t.price > 10_000_00) fail(`${t.name}: price must be between $0 and $10,000.`);
    if (!(t.fromRow >= 0 && t.toRow < rowCount && t.fromRow <= t.toRow)) fail(`${t.name}: pick rows inside the venue.`);
    for (let r = t.fromRow; r <= t.toRow; r++) {
      if (owner[r] !== -1) fail(`Row ${rowLetter(r)} is in two price blocks.`);
      owner[r] = i;
    }
  }
  const missing = owner.findIndex((o) => o === -1);
  if (missing !== -1) fail(`Row ${rowLetter(missing)} isn't in any price block.`);

  let slug = slugify(`${title}`);
  if (await db().event.findUnique({ where: { slug } })) slug = `${slug}-${randomBytes(3).toString("hex")}`;
  const tags = [...new Set(input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 8).map((t) => t.slice(0, 30));

  return db().$transaction(async (tx) => {
    const event = await tx.event.create({
      data: {
        organisationId, venueId: venue.id, slug, title, category: input.category, tags, description: input.description.trim().slice(0, 1000),
        startsAt, doorsAt: new Date(startsAt.getTime() - doors * 6e4), gate: input.gate.trim().slice(0, 20) || "Main", cover: input.cover, onSaleAt: now,
      },
    });
    const created: { id: string }[] = [];
    for (const [i, t] of tiers.entries()) {
      created.push(await tx.priceTier.create({ data: { organisationId, eventId: event.id, name: t.name, price: t.price, color: TIER_COLORS[i]!, accessNote: t.accessNote?.trim() || null, position: i } }));
    }
    const seats = await tx.seat.findMany({ where: { section: { venueId: venue.id } }, select: { id: true, rowIndex: true } });
    await tx.eventSeat.createMany({ data: seats.map((s) => ({ organisationId, eventId: event.id, seatId: s.id, tierId: created[owner[s.rowIndex]!]!.id, status: "AVAILABLE" as const })) });
    return event;
  });
}
