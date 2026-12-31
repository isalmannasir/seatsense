import type { MetadataRoute } from "next";
import { appUrl, listableEvents } from "@seatsense/core";

export const dynamic = "force-dynamic";

/** Public pages for search engines: the landing page, search, policies, and every listable event. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = appUrl();
  const events = await listableEvents();
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/discover`, changeFrequency: "daily", priority: 0.8 },
    ...events.map((e) => ({ url: `${base}/events/${e.slug}`, lastModified: e.updatedAt, changeFrequency: "daily" as const, priority: 0.7 })),
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
