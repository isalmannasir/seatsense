/**
 * Google event listings (SS-22): schema.org Event markup for each event page and the list of pages
 * for the sitemap. Only events that are on sale from approved organisers are listed; cancelled ones
 * keep their markup with EventCancelled, as Google asks.
 *
 * Docs: https://developers.google.com/search/docs/appearance/structured-data/event
 */
import { db } from "./db";
import { BOOKING_FEE_RATE } from "./seatlogic";

type ListedEvent = {
  slug: string; title: string; description: string; startsAt: Date; doorsAt: Date; status: string; updatedAt: Date;
  venue: { name: string; city: string; address: string | null };
  tiers: { price: number }[];
  organisation: { name: string; website: string | null };
};

/** JSON-LD for one event page. `free` is the number of seats anyone could hold now. */
export function eventJsonLd(e: ListedEvent, free: number, base: string) {
  const low = Math.min(...e.tiers.map((t) => t.price));
  const url = `${base}/events/${e.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.title,
    description: e.description,
    startDate: e.startsAt.toISOString(),
    doorTime: e.doorsAt.toISOString(),
    eventStatus: e.status === "CANCELLED" ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    image: [`${base}/opengraph-image.png`],
    url,
    location: {
      "@type": "Place",
      name: e.venue.name,
      address: { "@type": "PostalAddress", ...(e.venue.address ? { streetAddress: e.venue.address } : {}), addressLocality: e.venue.city, addressCountry: "US" },
    },
    organizer: { "@type": "Organization", name: e.organisation.name, ...(e.organisation.website ? { url: e.organisation.website } : {}) },
    ...(e.status === "CANCELLED" || !Number.isFinite(low)
      ? {}
      : {
          offers: {
            "@type": "Offer",
            url,
            price: (Math.round(low * (1 + BOOKING_FEE_RATE)) / 100).toFixed(2), // lowest ticket with the booking fee
            priceCurrency: "USD",
            availability: free > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
          },
        }),
  };
}

/** Event pages Google may list: upcoming, approved organisers, on sale or recently cancelled. */
export async function listableEvents(now = new Date()) {
  return db().event.findMany({
    where: { startsAt: { gt: now }, organisation: { approvedAt: { not: null } } },
    select: { slug: true, updatedAt: true, status: true },
    orderBy: { startsAt: "asc" },
    take: 5000,
  });
}

export async function freeSeatCount(eventId: string, now = new Date()) {
  return db().eventSeat.count({ where: { eventId, OR: [{ status: "AVAILABLE" }, { status: "HELD", heldUntil: { lt: now } }] } });
}
