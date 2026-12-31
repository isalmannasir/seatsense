import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signIn, waitForHold } from "./helpers";

test("a fan reads the policies, downloads their data and closes their account", async ({ page }) => {
  await page.goto("/signup");
  await expect(page.getByRole("link", { name: "Privacy policy" })).toBeVisible();
  await page.getByLabel("Name").fill("Maya Lee");
  await page.getByLabel("Email").fill("maya.e2e@example.com");
  await page.getByLabel(/Password/).fill("a long password 1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).not.toHaveURL(/signup/);

  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "Privacy policy" })).toBeVisible();
  await expect(page.getByText("Your card number never reaches our servers.")).toBeVisible();
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Terms of use" })).toBeVisible();

  await page.goto("/account");
  const download = page.waitForEvent("download");
  await page.getByTestId("download-data").click();
  const data = JSON.parse(await readFile((await (await download).path())!, "utf8"));
  expect(data.profile).toMatchObject({ name: "Maya Lee", email: "maya.e2e@example.com" });
  expect(JSON.stringify(data)).not.toContain("passwordHash");

  await page.getByTestId("close-open").click();
  await page.getByLabel("Your password").fill("a long password 1");
  await page.getByLabel("Type CLOSE to confirm").fill("nope");
  await page.getByTestId("close-account").click();
  await expect(page.getByRole("alert").filter({ hasText: "CLOSE" })).toHaveText("Type CLOSE to confirm.");
  await page.getByLabel("Type CLOSE to confirm").fill("close");
  await page.getByTestId("close-account").click();
  await expect(page.getByText("Your account is closed.")).toBeVisible();

  await page.getByLabel("Email").fill("maya.e2e@example.com");
  await page.getByLabel("Password").fill("a long password 1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /\w/ })).toBeVisible();
  await expect(page).toHaveURL(/signin/);
});

test("a fan with tickets for an upcoming show is told why they can't close yet", async ({ page }) => {
  await signIn(page, "hira@seatsense.demo", "/events/sufi-nights-live?group=1");
  await waitForHold(page);
  await page.getByTestId("hold-button").click();
  await page.getByTestId("pay-full").click();
  await expect(page).toHaveURL(/\/tickets$/);
  await page.goto("/account");
  await expect(page.getByTestId("close-blocker")).toContainText("upcoming event");
});
