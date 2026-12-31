import { expect, test } from "@playwright/test";

test("event pages carry Google event markup, and the sitemap and robots file point search engines at them", async ({ page, request }) => {
  await page.goto("/events/sufi-nights-live");
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(ld).toMatchObject({ "@type": "Event", name: "Sufi Nights Live", location: { "@type": "Place" }, offers: { priceCurrency: "USD" } });
  await expect(page).toHaveTitle(/Sufi Nights Live/);

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/events/sufi-nights-live</loc>");
  expect(sitemap).not.toContain("/organiser");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /checkout");
  expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
});
