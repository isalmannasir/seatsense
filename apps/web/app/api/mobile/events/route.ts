import { discover, fmtDay, fmtMoney, listEvents, type EventCard } from "@seatsense/core";
import { baseUrl } from "@/lib/base-url";
import { json } from "@/lib/mobile-api";

export const dynamic = "force-dynamic";

/** Upcoming events, or a search (`?q=`) with the same rules or AI as the website. Booking opens on the website. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 200) ?? "";
  const [found, base] = await Promise.all([q ? discover(q).then((r) => r.results) : listEvents(), baseUrl()]);
  const card = (e: EventCard) => ({ id: e.id, title: e.title, category: e.category, venue: e.venue, date: fmtDay(e.startsAt), from: fmtMoney(e.minPrice), url: `${base}/events/${e.slug}` });
  return json({ events: found.slice(0, 30).map(card) });
}
