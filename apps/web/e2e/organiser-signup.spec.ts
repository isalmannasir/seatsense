import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("a new organiser signs up, waits for approval, and a SeatSense admin approves them", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "List your events" }).click();
  await expect(page).toHaveURL(/\/signin/);
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Name").fill("Lena Park");
  await page.getByLabel("Email").fill("lena.e2e@harborhall.example");
  await page.getByLabel(/Password/).fill("a long password 1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Sell tickets on SeatSense" })).toBeVisible();

  await page.getByLabel("Organisation name").fill("Harbor Hall Presents");
  await page.getByLabel(/Website/).fill("harborhall.example");
  await page.getByLabel("What events do you run?").fill("Comedy nights twice a month.");
  await page.getByTestId("start-organiser").click();
  await expect(page.getByRole("heading", { name: "Your events" })).toBeVisible();
  await expect(page.getByTestId("awaiting-approval")).toContainText("Harbor Hall Presents is waiting for approval.");

  // Fans can't reach the admin page; the SeatSense admin can.
  await page.goto("/admin/organisers");
  await expect(page.getByText("404")).toBeVisible();
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "organiser@seatsense.demo", "/admin/organisers");
  const row = admin.getByTestId("pending-organiser").filter({ hasText: "Harbor Hall Presents" });
  await expect(row).toContainText("lena.e2e@harborhall.example");
  await row.getByTestId("approve").click();
  await expect(row).toHaveCount(0);

  await page.goto("/organiser");
  await expect(page.getByTestId("awaiting-approval")).toHaveCount(0);
});
