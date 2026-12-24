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

test("fans can't open the organiser dashboard", async ({ page }) => {
  await signIn(page, "zara@seatsense.demo");
  await page.goto("/organiser");
  await expect(page).toHaveURL("http://127.0.0.1:3100/");
});
