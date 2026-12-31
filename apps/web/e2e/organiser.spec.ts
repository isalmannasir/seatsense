import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("organiser sees sales, blocks, fan searches and a suggestion", async ({ page }) => {
  await signIn(page, "organiser@seatsense.demo", "/organiser");
  await page.getByRole("link", { name: /Sufi Nights Live/ }).click();
  await expect(page.getByRole("heading", { name: "Sufi Nights Live" })).toBeVisible();
  await expect(page.getByTestId("stat-Tickets sold")).toHaveText(/\d+ \/ 200/);
  await expect(page.getByText("Sold by block")).toBeVisible();
  await expect(page.getByText("“seats together for 6 under $30”")).toBeVisible();
  await expect(page.getByText(/Gold is selling slower than other blocks/)).toBeVisible();
});

test("fans can't open the organiser dashboard; they're offered organiser sign-up instead", async ({ page }) => {
  await signIn(page, "zara@seatsense.demo");
  await page.goto("/organiser");
  await expect(page).toHaveURL("http://127.0.0.1:3100/organiser/start");
  await page.goto("/organiser/events/anything/sales");
  await expect(page.getByRole("heading", { name: "Sell tickets on SeatSense" })).toBeVisible();
});

test("gate staff let a ticket in once and stop the copy", async ({ page, browser }) => {
  await signIn(page, "danish@seatsense.demo", "/tickets"); // has seeded tickets
  const title = (await page.locator("article h2").first().textContent())!.trim();
  const code = (await page.getByTestId("ticket-code").first().textContent())!.trim();

  const staff = await browser.newPage();
  await signIn(staff, "organiser@seatsense.demo", "/organiser");
  await staff.getByRole("link", { name: new RegExp(`^${title}`) }).first().click();
  await staff.getByRole("link", { name: "Check-in" }).click();
  await staff.getByLabel("Ticket code").fill(code);
  await staff.getByTestId("check-in").click();
  await expect(staff.getByTestId("check-in-result")).toContainText("Let in");
  await staff.getByLabel("Ticket code").fill(code);
  await staff.getByTestId("check-in").click();
  await expect(staff.getByTestId("check-in-result")).toContainText("Already scanned");
});

test("organiser creates an event on a new venue and fans can book it", async ({ page }) => {
  await signIn(page, "organiser@seatsense.demo", "/organiser");
  await page.getByRole("link", { name: "New event" }).click();
  await page.getByLabel("Title").fill("Jazz at the Pier");
  await page.getByLabel("Category").selectOption("Live music");
  await page.getByLabel("Date").fill("2027-06-12");
  await page.getByLabel("Venue", { exact: true }).selectOption({ label: "Add a new venue…" });
  await page.getByLabel("Venue name").fill("Pier 4 Hall");
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Fewer rows", exact: true }).click(); // 10 -> 6 rows
  await expect(page.getByText("Rows D–F")).toBeVisible(); // VIP keeps A–C, Gold takes the rest
  await page.getByTestId("publish").click();

  await expect(page.getByRole("heading", { name: "Jazz at the Pier" })).toBeVisible();
  await expect(page.getByTestId("stat-Tickets sold")).toHaveText("0 / 120");

  await page.goto("/?q=jazz");
  await page.getByRole("link", { name: /Jazz at the Pier/ }).first().click();
  await expect(page.getByTestId("total")).toBeVisible();
});

test("the event form explains what's wrong", async ({ page }) => {
  await signIn(page, "organiser@seatsense.demo", "/organiser/events/new");
  await page.getByLabel("Title").fill("Old show");
  await page.getByLabel("Date").fill("2020-01-01");
  await page.getByTestId("publish").click();
  await expect(page.getByRole("alert").filter({ hasText: "future" })).toHaveText("The event must start in the future.");
});
