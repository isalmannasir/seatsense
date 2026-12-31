import { expect, test } from "@playwright/test";
import { PASSWORD } from "./helpers";

test("forgot password: the emailed link sets a new password once", async ({ page, request }) => {
  await page.goto("/signin");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.waitForLoadState("networkidle"); // let the form hydrate first, or React resets what we typed
  await page.getByLabel("Email").fill("usman@seatsense.demo");
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  let mail: { to: string[]; text: string } | null = null;
  await expect.poll(async () => (mail = await (await request.get("http://127.0.0.1:3199/last")).json())?.to?.[0]).toBe("usman@seatsense.demo");
  const link = /http:\/\/127\.0\.0\.1:3100\/reset\?token=[\w-]+/.exec(mail!.text)![0];

  await page.goto(link);
  await page.getByLabel(/New password/).fill("usman-new-password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(/\/tickets/);

  await page.context().clearCookies();
  await page.goto(link);
  await page.getByLabel(/New password/).fill("another-password-1");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "expired" })).toBeVisible();

  await page.goto("/signin");
  await page.getByLabel("Email").fill("usman@seatsense.demo");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "don't match" })).toBeVisible();
});
