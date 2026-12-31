import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("visitors see the landing page, try the seat picker and search from it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Describe the night. Get the seats.");
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toHaveAttribute("href", "/signin");

  // The demo runs the app's own seat picker on the design's hall.
  await expect(page.getByTestId("demo-reason")).toHaveText(/^Row E, center block: together/);
  await expect(page.locator("[data-picked]")).toHaveCount(4);
  await page.getByRole("button", { name: "2 people" }).click();
  await expect(page.locator("[data-picked]")).toHaveCount(2);

  await page.getByLabel("Describe the night you want").fill("comedy tonight for 2");
  await page.getByRole("button", { name: "Find events" }).click();
  await expect(page).toHaveURL(/\/discover\?q=comedy/);
  await expect(page.locator("[data-chip]").first()).toBeVisible();
});

test("the page fits a phone and every image and icon loads", async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  const urls = await page.locator("link[rel=icon], link[rel=apple-touch-icon], meta[property='og:image'], main img").evaluateAll((els) =>
    els.map((e) => e.getAttribute("href") ?? e.getAttribute("src") ?? new URL(e.getAttribute("content")!).pathname),
  );
  expect(urls.length).toBeGreaterThanOrEqual(6);
  for (const url of urls) expect((await request.get(url)).status(), url).toBe(200);
});

test("signed-in fans and old search links go straight to search", async ({ page }) => {
  await page.goto("/?q=jazz");
  await expect(page).toHaveURL(/\/discover\?q=jazz/);
  await signIn(page, "hira@seatsense.demo");
  await page.goto("/");
  await expect(page).toHaveURL(/\/discover$/);
});
