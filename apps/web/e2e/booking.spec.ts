import { expect, test } from "@playwright/test";
import { QUERY, signIn, waitForHold } from "./helpers";

test("describe the night, get the event, hold the best seats, pay, get tickets", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Describe the night you want").fill(QUERY);
  await page.getByRole("button", { name: "Find events" }).click();

  // F1: chips it understood, events sorted by match
  await expect(page.locator("[data-chip]")).toHaveText(["This weekend", "Group of 4", "Live music", "Under $50"]);
  const first = page.locator("article").first();
  await expect(first).toContainText("Sufi Nights Live");
  await expect(first).toContainText(/\d+% match/);
  await first.getByRole("link", { name: "Get seats" }).click();

  // F2: best seats for the group, explained, priced like the design
  await expect(page.getByRole("heading", { name: "Choose your seats" })).toBeVisible();
  await expect(page.getByTestId("pick-reason")).toHaveText(
    "Row E, center block: together, clear view of the stage, 100\u00a0ft from the nearest exit. Within your $50 per-person budget.",
  );
  for (const s of ["E11", "E12", "E13", "E14"]) await expect(page.locator(`[data-seat=${s}]`)).toHaveAttribute("data-state", "mine");
  await expect(page.getByTestId("total")).toHaveText("$178.20");

  // Not signed in: the button sends you to sign in and back
  await page.getByTestId("hold-button").click();
  await expect(page).toHaveURL(/signin/);
  await page.getByLabel("Email").fill("zara@seatsense.demo");
  await page.getByLabel("Password").fill("seatsense-demo-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/events\/sufi-nights-live/);
  await waitForHold(page);

  // Changing the pick re-holds and re-explains
  await page.locator("[data-seat=E14]").click();
  await expect(page.getByTestId("total")).not.toHaveText("$178.20");
  await page.locator("[data-seat=E14]").click();
  await expect(page.getByTestId("total")).toHaveText("$178.20");
  await waitForHold(page);

  await page.getByTestId("hold-button").click();
  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  await page.getByTestId("pay-full").click();

  // F3: the ticket
  await expect(page).toHaveURL(/\/tickets$/);
  const ticket = page.getByTestId("ticket").first();
  await expect(ticket).toContainText("Sufi Nights Live");
  await expect(ticket).toContainText("Gold");
  await expect(ticket).toContainText("11–14");
  await expect(ticket).toContainText("Scan at Gate 3");
  await expect(ticket.getByRole("img", { name: "QR code for seat E11" })).toBeVisible();

  // Sold seats show as sold for everyone else
  await page.goto("/events/sufi-nights-live");
  await expect(page.locator("[data-seat=E11]")).toHaveAttribute("data-state", "sold");
});

test("two fans can't hold the same seat", async ({ browser }) => {
  const a = await browser.newPage();
  const b = await browser.newPage();
  await signIn(a, "hamza@seatsense.demo");
  await signIn(b, "mehak@seatsense.demo");
  await a.goto("/events/hawks-vs-comets-city-derby?group=2");
  await waitForHold(a);
  const held = await a.locator("[data-state=mine]").first().getAttribute("data-seat");
  await b.goto("/events/hawks-vs-comets-city-derby?group=2");
  await expect(b.locator(`[data-seat=${held}]`)).toHaveAttribute("data-state", "sold");
  await b.locator(`[data-seat=${held}]`).click({ force: true });
  await expect(b.locator(`[data-seat=${held}]`)).toHaveAttribute("data-state", "sold");
});
