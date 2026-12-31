import type { MetadataRoute } from "next";
import { appUrl } from "@seatsense/core";

/** Keep private and one-person pages (accounts, checkout, payment and ticket links) out of search. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/account", "/admin", "/api/", "/checkout", "/invite/", "/organiser", "/pay/", "/split/", "/t/", "/tickets", "/transfer/", "/reset", "/forgot"] }],
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
