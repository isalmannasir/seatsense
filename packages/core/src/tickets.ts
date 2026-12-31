import { db } from "./db";

/** A fan's tickets, grouped by order, soonest event first. */
export async function myTickets(userId: string, now = new Date()) {
  const found = await db().order.findMany({
    where: {
      // Orders you bought, plus tickets friends sent you (SS-20).
      OR: [{ userId }, { tickets: { some: { holderUserId: userId } } }],
      status: { in: ["PAID", "REFUND_DUE", "REFUNDED"] },
      event: { startsAt: { gt: new Date(now.getTime() - 6 * 3600e3) } },
    },
    include: {
      event: { include: { venue: true } },
      tickets: { include: { eventSeat: { include: { seat: true, tier: true } } } },
    },
    orderBy: [{ event: { startsAt: "asc" } }, { createdAt: "asc" }],
  });
  // Tickets go to whoever holds them now; refunds stay with the buyer.
  const mine = (o: (typeof found)[number]) => (o.status === "PAID" ? o.tickets.filter((t) => (t.holderUserId ?? o.userId) === userId) : o.userId === userId ? o.tickets : []);
  const orders = found.map((o) => ({ ...o, tickets: mine(o) })).filter((o) => o.tickets.length > 0 || (o.userId === userId && o.status !== "PAID"));
  return orders.map((o) => {
    const seats = o.tickets.map((t) => t.eventSeat.seat).sort((a, b) => a.rowIndex - b.rowIndex || a.number - b.number);
    const rows = [...new Set(seats.map((s) => s.row))];
    const nums = seats.map((s) => s.number);
    const adjacent = rows.length === 1 && nums.every((n, i) => i === 0 || n === nums[i - 1]! + 1);
    return {
      orderId: o.id,
      status: o.status,
      total: o.total,
      event: o.event,
      tier: o.tickets[0]?.eventSeat.tier.name ?? "",
      row: rows.join(", "),
      seats: adjacent && nums.length > 1 ? `${nums[0]}–${nums[nums.length - 1]}` : nums.join(", "),
      tickets: o.tickets.map((t) => ({ id: t.id, code: t.code, seat: `${t.eventSeat.seat.row}${t.eventSeat.seat.number}`, holderName: t.holderName })),
      holderName: o.tickets[0]?.holderName ?? "",
      /** True when a friend sent these tickets, rather than you buying them. */
      received: o.userId !== userId,
    };
  });
}

export async function ticketByCode(code: string) {
  return db().ticket.findUnique({
    where: { code },
    include: { eventSeat: { include: { seat: true, tier: true } }, order: { include: { event: { include: { venue: true } } } } },
  });
}
