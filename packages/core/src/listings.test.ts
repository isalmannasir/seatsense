import { describe, expect, it } from "vitest";
import { eventJsonLd } from "./listings";

const e = {
  slug: "late-laughs", title: "Late Laughs", description: "Comedy.", startsAt: new Date("2027-03-05T02:00:00Z"), doorsAt: new Date("2027-03-05T01:00:00Z"),
  status: "ON_SALE", updatedAt: new Date(), venue: { name: "Harbor Hall", city: "New York", address: "120 Harbor St, New York, NY 10004" },
  tiers: [{ price: 4500 }, { price: 2500 }], organisation: { name: "Harbor Hall Presents", website: "https://harborhall.example/" },
};

describe("Google event markup", () => {
  it("has Google's required fields and the lowest price with the fee", () => {
    const ld = eventJsonLd(e, 12, "https://seats.test");
    expect(ld).toMatchObject({
      "@type": "Event", name: "Late Laughs", startDate: "2027-03-05T02:00:00.000Z", eventStatus: "https://schema.org/EventScheduled",
      location: { "@type": "Place", name: "Harbor Hall", address: { streetAddress: "120 Harbor St, New York, NY 10004", addressLocality: "New York", addressCountry: "US" } },
      offers: { price: "26.00", priceCurrency: "USD", availability: "https://schema.org/InStock", url: "https://seats.test/events/late-laughs" },
      organizer: { name: "Harbor Hall Presents", url: "https://harborhall.example/" },
    });
  });

  it("marks sold-out and cancelled events the way Google asks", () => {
    expect(eventJsonLd(e, 0, "https://s").offers?.availability).toBe("https://schema.org/SoldOut");
    const c = eventJsonLd({ ...e, status: "CANCELLED", venue: { ...e.venue, address: null } }, 5, "https://s");
    expect(c.eventStatus).toBe("https://schema.org/EventCancelled");
    expect(c.startDate).toBe(e.startsAt.toISOString()); // dates stay as they were
    expect(c).not.toHaveProperty("offers");
    expect(c.location.address).not.toHaveProperty("streetAddress");
  });
});
