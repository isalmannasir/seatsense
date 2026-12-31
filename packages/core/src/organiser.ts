import { db } from "./db";
import { fmtMoney, startOfLocalDay } from "./time";

export type SalesDashboard = Awaited<ReturnType<typeof salesDashboard>>;

/** Sales view for one event (spec F5). Only organisers of the event's organisation may call this. */
export async function salesDashboard(eventId: string, organisationIds: string[], now = new Date()) {
  const event = await db().event.findFirst({
    where: { id: eventId, organisationId: { in: organisationIds } },
    include: { venue: true, tiers: { orderBy: { position: "asc" } } },
  });
  if (!event) return null;

  const [seatCounts, orders, searches] = await Promise.all([
    db().eventSeat.groupBy({ by: ["tierId", "status"], where: { eventId }, _count: { _all: true } }),
    db().order.findMany({ where: { eventId, status: "PAID" }, select: { total: true, groupSize: true, createdAt: true } }),
    db().searchQuery.findMany({ where: { eventId }, select: { query: true, filters: true } }),
  ]);

  const capacity = seatCounts.reduce((a, c) => a + c._count._all, 0);
  const sold = seatCounts.filter((c) => c.status === "SOLD").reduce((a, c) => a + c._count._all, 0);
  const revenue = orders.reduce((a, o) => a + o.total, 0);
  const groupTickets = orders.filter((o) => o.groupSize >= 3).reduce((a, o) => a + o.groupSize, 0);
  const ticketsInOrders = orders.reduce((a, o) => a + o.groupSize, 0);
  const daysToShow = Math.max(0, Math.ceil((startOfLocalDay(event.startsAt).getTime() - startOfLocalDay(now).getTime()) / 864e5));

  // Cumulative tickets per day since on-sale.
  const start = startOfLocalDay(event.onSaleAt).getTime();
  const days = Math.max(1, Math.ceil((startOfLocalDay(now).getTime() - start) / 864e5) + 1);
  const perDay = new Array<number>(days).fill(0);
  for (const o of orders) {
    const d = Math.min(days - 1, Math.max(0, Math.floor((o.createdAt.getTime() - start) / 864e5)));
    perDay[d]! += o.groupSize;
  }
  let run = 0;
  const cumulative = perDay.map((n) => (run += n));

  const byTier = event.tiers.map((t) => {
    const total = seatCounts.filter((c) => c.tierId === t.id).reduce((a, c) => a + c._count._all, 0);
    const s = seatCounts.filter((c) => c.tierId === t.id && c.status === "SOLD").reduce((a, c) => a + c._count._all, 0);
    return { id: t.id, name: t.name, color: t.color, price: t.price, sold: s, total, rate: total ? s / total : 0 };
  });

  const counts = new Map<string, { query: string; count: number }>();
  for (const s of searches) {
    const k = s.query.trim().toLowerCase().replace(/\s+/g, " ");
    const c = counts.get(k) ?? counts.set(k, { query: s.query.trim(), count: 0 }).get(k)!;
    c.count++;
  }
  const topSearches = [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 4);

  // Suggestion for the slowest block: match it to the budget groups ask for most often.
  let suggestion: { tier: string; text: string; bundlePrice: number } | null = null;
  const slow = [...byTier].filter((t) => t.total > 0 && t.rate < 1).sort((a, b) => a.rate - b.rate)[0];
  if (slow && byTier.length > 1) {
    const budgets = new Map<number, number>();
    for (const s of searches) {
      const f = s.filters as { groupSize?: number; maxPrice?: number };
      if ((f.groupSize ?? 0) >= 4 && typeof f.maxPrice === "number" && f.maxPrice > 0 && f.maxPrice < slow.price) budgets.set(f.maxPrice, (budgets.get(f.maxPrice) ?? 0) + 1);
    }
    const top = [...budgets.entries()].sort((a, b) => b[1] - a[1])[0];
    const per = top ? Math.max(100, Math.floor((top[0] - 1) / 100) * 100) : Math.floor((slow.price * 0.85) / 100) * 100;
    const bundlePrice = per * 4;
    const ask = top
      ? `Groups of 4+ asking for "under ${fmtMoney(top[0])}" make up ${top[1].toLocaleString("en-US")} searches.`
      : "Groups of 4+ are the biggest share of bookings.";
    suggestion = {
      tier: slow.name,
      bundlePrice,
      text: `${slow.name} is selling slower than other blocks. ${ask} A 4-ticket ${slow.name} bundle at ${fmtMoney(bundlePrice)} would ${top ? "match them" : "help fill it"}.`,
    };
  }

  return {
    event: { id: event.id, title: event.title, startsAt: event.startsAt, venue: `${event.venue.name}, ${event.venue.city}`, status: event.status, cancelReason: event.cancelReason },
    sold, capacity, revenue,
    groupShare: ticketsInOrders ? groupTickets / ticketsInOrders : 0,
    daysToShow, cumulative, byTier, topSearches, suggestion,
  };
}
