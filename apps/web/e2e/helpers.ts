import { expect, type Page } from "@playwright/test";

export const PASSWORD = "seatsense-demo-1";
export const QUERY = "something fun with friends this weekend, live music, under Rs 5,000";

export async function signIn(page: Page, email: string, next = "/") {
  await page.goto(`/signin?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/signin/);
}

/** Waits until the seat map shows a running hold countdown. */
export async function waitForHold(page: Page) {
  await expect(page.getByTestId("hold-button")).toHaveText(/Hold seats · \d:\d\d/);
  await expect(page.getByTestId("hold-button")).not.toHaveText(/10:00/, { timeout: 10_000 });
}
