import { randomBytes } from "node:crypto";
import { db } from "./db";
import { hashPassword } from "./auth";
import { parseQuery } from "./search";
import { addDays, atLocal, localWeekday, startOfLocalDay } from "./time";

/** Demo data for local runs and tests. Wipes every table first, so never point it at production. */
export const DEMO_PASSWORD = "seatsense-demo-1";
export const DEMO_FAN = { email: "zara@seatsense.demo", name: "Zara Ahmed", phone: "+12125550100" };
export const DEMO_ORGANISER = { email: "organiser@seatsense.demo", name: "Fatima Pervez" };

/** Launch city shown on venues (placeholder until Muhammad picks one). */
const CITY = process.env["APP_CITY"] || "New York";

// Sold/available pattern of the main-hall map on nexlsolutions.com/work/seatsense (x = sold).
const SUFI_PATTERN = [
  "xVVxV xVVxxVxVVx VxVxx",
  "xxVxV xVVxVxxVVx VxVVx",
  "VVxVV VxVVVVxVVV xVVVV",
  "gggxg ggxggggxgg gxggg",
  "ggggx gggxggggxg ggxgg",
  "xgggg ggggxggggx gggxg",
  "gxggg xggggxgggg ggggx",
  "ggxgg gxggggxggg xgggg",
  "gggxg ggxggggxgg gxggg",
  "ggggx gggxggggxg ggxgg",
];

type Layout = { sections: [string, number][]; rows: number };
const EXPO: Layout = { sections: [["Left", 5], ["Center", 10], ["Right", 5]], rows: 10 };

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

export async function seedDemo(now = new Date()) {
  if (process.env["NODE_ENV"] === "production" && !process.env["SEED_ALLOW"]) throw new Error("Refusing to seed in production");
  const d = db();
  await d.$executeRawUnsafe(
    `TRUNCATE "RateLimit","Outbox","SearchQuery","PaymentShare","SplitPayment","Ticket","Order","EventSeat","Hold","PriceTier","Event","Exit","Seat","Section","Venue","Session","Membership","User","Organisation" CASCADE`,
  );
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const org = await d.organisation.create({ data: { name: "Nexl Live Events" } });
  const organiser = await d.user.create({ data: { ...DEMO_ORGANISER, passwordHash } });
  await d.membership.create({ data: { organisationId: org.id, userId: organiser.id, role: "ADMIN" } });
  const fan = await d.user.create({ data: { ...DEMO_FAN, passwordHash } });
  const friends = await Promise.all(
    ["Hamza Ali", "Mehak Raza", "Danish Khan", "Ayesha Siddiqui", "Bilal Qureshi", "Sana Mir", "Usman Tariq", "Hira Javed"].map((name, i) =>
      d.user.create({ data: { name, email: `${name.split(" ")[0]!.toLowerCase()}@seatsense.demo`, phone: `+1212555011${i}`, passwordHash } }),
    ),
  );

  async function venue(name: string, city: string, layout: Layout, exits: { name: string; rowIndex: number; column: number; stepFree?: boolean }[]) {
    const v = await d.venue.create({ data: { organisationId: org.id, name, city, rowDepthM: 2, seatWidthM: 1 } });
    let column = 0;
    for (const [i, [secName, width]] of layout.sections.entries()) {
      const sec = await d.section.create({ data: { organisationId: org.id, venueId: v.id, name: secName, position: i } });
      const data = [];
      for (let r = 0; r < layout.rows; r++) {
        for (let c = 0; c < width; c++) {
          data.push({ organisationId: org.id, sectionId: sec.id, row: String.fromCharCode(65 + r), rowIndex: r, number: column + c + i + 1, column: column + c });
        }
      }
      await d.seat.createMany({ data });
      column += width; // seat numbers skip one at each aisle, so Center starts at 7
    }
    await d.exit.createMany({ data: exits.map((x) => ({ organisationId: org.id, venueId: v.id, stepFree: false, ...x })) });
    return v;
  }

  const backExits = (layout: Layout) => {
    const width = layout.sections.reduce((a, [, w]) => a + w, 0);
    return [
      { name: "Gate 3", rowIndex: layout.rows + 9, column: (width - 1) / 2, stepFree: true },
      { name: "Gate 4", rowIndex: layout.rows + 9, column: -2 },
      { name: "Gate 5", rowIndex: layout.rows + 9, column: width + 1 },
    ];
  };
  const SMALL: Layout = { sections: [["Left", 4], ["Center", 8], ["Right", 4]], rows: 8 };
  const expo = await venue("Harbor Hall", CITY, EXPO, backExits(EXPO));
  const gaddafi = await venue("Eastside Arena", CITY, { sections: [["West", 6], ["Pavilion", 12], ["East", 6]], rows: 10 }, backExits(EXPO));
  const alhamra2 = await venue("The Lantern Room", CITY, SMALL, backExits(SMALL));
  const packages = await venue("Pier 9 Stage", CITY, SMALL, backExits(SMALL));
  const fort = await venue("Dockside Yard", CITY, SMALL, backExits(SMALL));
  const alhamraMall = await venue("Hudson Lecture Hall", CITY, SMALL, backExits(SMALL));

  // Dates relative to "now" so the demo always has a weekend ahead.
  const today = startOfLocalDay(now);
  const wd = localWeekday(now);
  const fri = addDays(today, wd === 6 ? -1 : wd === 0 ? -2 : (5 - wd + 7) % 7);
  const sat = addDays(fri, 1);
  const sun = addDays(fri, 2);

  type Spec = {
    slug: string; title: string; category: string; tags: string[]; description: string; venue: typeof expo; startsAt: Date;
    cover: string; gate: string; tiers: { name: string; price: number; color: string; rows: number[]; accessNote?: string }[]; soldRate?: number;
  };
  const gold = "#4b3e64";
  const specs: Spec[] = [
    { slug: "sufi-nights-live", title: "Sufi Nights Live", category: "Live music", tags: ["live music", "sufi", "qawwali", "friends", "night out", "fun"], description: "An evening of sufi and qawwali under the lights at Harbor Hall.", venue: expo, startsAt: atLocal(sat, 20), cover: "mic", gate: "3",
      tiers: [{ name: "VIP", price: 9000, color: "#7c3aed", rows: [0, 1, 2], accessNote: "Gate 3, lift to VIP" }, { name: "Gold", price: 4500, color: gold, rows: [3, 4, 5, 6, 7, 8, 9], accessNote: "Gate 3, lift to Gold" }] },
    { slug: "hawks-vs-comets-city-derby", title: "Hawks vs Comets: City Derby", category: "Sports", tags: ["basketball", "game", "sports", "friends", "night"], description: "The crosstown derby, courtside.", venue: gaddafi, startsAt: atLocal(sun, 19), cover: "trophy", gate: "7",
      tiers: [{ name: "Enclosure", price: 2000, color: gold, rows: [3, 4, 5, 6, 7, 8, 9] }, { name: "Premium", price: 6000, color: "#7c3aed", rows: [0, 1, 2] }], soldRate: 0.45 },
    { slug: "stand-up-late-night-laughs", title: "Stand-up: Late Night Laughs", category: "Comedy", tags: ["comedy", "stand-up", "friends", "fun", "night"], description: "The city's sharpest comics, late.", venue: alhamra2, startsAt: atLocal(fri, 21), cover: "smile", gate: "1",
      tiers: [{ name: "Front", price: 3000, color: "#7c3aed", rows: [0, 1] }, { name: "Standard", price: 1800, color: gold, rows: [2, 3, 4, 5, 6, 7] }], soldRate: 0.5 },
    { slug: "unplugged-sessions", title: "Unplugged Sessions", category: "Live music", tags: ["live music", "acoustic", "unplugged", "chill"], description: "Acoustic sets from new local artists.", venue: packages, startsAt: atLocal(addDays(sat, 7), 19), cover: "music", gate: "2",
      tiers: [{ name: "Gold", price: 3200, color: gold, rows: [2, 3, 4, 5, 6, 7] }, { name: "VIP", price: 6000, color: "#7c3aed", rows: [0, 1] }], soldRate: 0.35 },
    { slug: "food-street-night-market", title: "Night Market Food Street", category: "Food", tags: ["food", "market", "family", "fun", "outdoors"], description: "Street food stalls by the water.", venue: fort, startsAt: atLocal(addDays(fri, 6), 18), cover: "food", gate: "Main",
      tiers: [{ name: "Entry", price: 0, color: gold, rows: [0, 1, 2, 3, 4, 5, 6, 7] }], soldRate: 0.2 },
    { slug: "city-lit-fest-talks", title: "City Lit Fest Talks", category: "Talks", tags: ["talks", "books", "literature", "culture"], description: "Authors in conversation.", venue: alhamraMall, startsAt: atLocal(addDays(sun, 7), 11), cover: "book", gate: "1",
      tiers: [{ name: "General", price: 800, color: gold, rows: [0, 1, 2, 3, 4, 5, 6, 7] }], soldRate: 0.3 },
    { slug: "qawwali-under-the-stars", title: "Qawwali Under the Stars", category: "Live music", tags: ["live music", "qawwali", "sufi", "outdoors"], description: "Open-air qawwali night.", venue: alhamraMall, startsAt: atLocal(addDays(fri, 14), 21), cover: "mic", gate: "2",
      tiers: [{ name: "Gold", price: 3500, color: gold, rows: [2, 3, 4, 5, 6, 7] }, { name: "VIP", price: 7000, color: "#7c3aed", rows: [0, 1] }], soldRate: 0.25 },
    { slug: "comedy-open-mic", title: "Comedy Open Mic", category: "Comedy", tags: ["comedy", "stand-up", "cheap", "fun"], description: "New comics, ten minutes each.", venue: alhamra2, startsAt: atLocal(addDays(sat, 7), 21), cover: "smile", gate: "1",
      tiers: [{ name: "Standard", price: 1000, color: gold, rows: [0, 1, 2, 3, 4, 5, 6, 7] }], soldRate: 0.3 },
  ];

  const events = [];
  for (const [i, s] of specs.entries()) {
    const onSaleAt = addDays(today, -30);
    const e = await d.event.create({
      data: { organisationId: org.id, venueId: s.venue.id, slug: s.slug, title: s.title, category: s.category, tags: s.tags, description: s.description,
        startsAt: s.startsAt, doorsAt: new Date(s.startsAt.getTime() - 3600e3), gate: s.gate, cover: s.cover, onSaleAt },
    });
    const tiers: { spec: Spec["tiers"][number]; row: { id: string } }[] = [];
    for (const [p, t] of s.tiers.entries()) {
      tiers.push({ spec: t, row: await d.priceTier.create({ data: { organisationId: org.id, eventId: e.id, name: t.name, price: t.price, color: t.color, accessNote: t.accessNote ?? null, position: p } }) });
    }
    const seats = await d.seat.findMany({ where: { section: { venueId: s.venue.id } }, include: { section: true }, orderBy: [{ rowIndex: "asc" }, { column: "asc" }] });
    const rand = rng(1000 + i);
    const data = seats.map((seat) => {
      const tier = tiers.find((t) => t.spec.rows.includes(seat.rowIndex)) ?? tiers[tiers.length - 1]!;
      let sold: boolean;
      if (s.slug === "sufi-nights-live") sold = SUFI_PATTERN[seat.rowIndex]!.replace(/ /g, "")[seat.column] === "x";
      else sold = rand() < (s.soldRate ?? 0.3);
      return { organisationId: org.id, eventId: e.id, seatId: seat.id, tierId: tier.row.id, status: sold ? ("SOLD" as const) : ("AVAILABLE" as const), soldAt: sold ? now : null };
    });
    await d.eventSeat.createMany({ data });
    events.push({ event: e, spec: s });
  }

  // Past orders for every sold seat, grouped by row, spread over the on-sale period with sales picking up over time.
  const buyers = [fan, ...friends];
  for (const [ei, { event }] of events.entries()) {
    const sold = await d.eventSeat.findMany({ where: { eventId: event.id, status: "SOLD" }, include: { seat: true, tier: true }, orderBy: [{ seat: { rowIndex: "asc" } }, { seat: { column: "asc" } }] });
    const rand = rng(77 + ei);
    const start = addDays(today, -30).getTime();
    const span = now.getTime() - start - 3600e3;
    for (let i = 0; i < sold.length; ) {
      const size = Math.min(sold.length - i, 1 + Math.floor(rand() * 5));
      const group = sold.slice(i, i + size);
      i += size;
      const t = start + span * Math.sqrt(rand()); // more sales closer to the show
      const buyer = buyers[1 + Math.floor(rand() * (buyers.length - 1))]!;
      const subtotal = group.reduce((a, s) => a + s.tier.price, 0);
      const fee = Math.round(subtotal * 0.04);
      const discount = group.length >= 4 ? Math.round(subtotal * 0.05) : 0;
      const order = await d.order.create({
        data: { organisationId: org.id, eventId: event.id, userId: buyer.id, status: "PAID", subtotal, fee, discount, total: subtotal + fee - discount, groupSize: group.length, createdAt: new Date(t) },
      });
      await d.ticket.createMany({
        data: group.map((s) => ({ organisationId: org.id, orderId: order.id, eventSeatId: s.id, holderName: buyer.name, code: randomBytes(10).toString("hex").toUpperCase() })),
      });
    }
  }

  // What fans asked for when they opened Sufi Nights from search.
  const sufi = events[0]!.event;
  const asks: [string, number][] = [["seats together for 6 under $30", 41], ["close to the stage", 34], ["good view, not too loud", 27], ["wheelchair access near exit", 6], ["live music with friends this weekend under $50", 18]];
  await d.searchQuery.createMany({
    data: asks.flatMap(([query, n]) => Array.from({ length: n }, () => ({ organisationId: org.id, eventId: sufi.id, query, filters: parseQuery(query, now) }))),
  });

  return { org, organiser, fan, events: events.map((e) => e.event) };
}
