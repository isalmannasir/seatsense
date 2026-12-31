import { expect, test } from "@playwright/test";
import { MAIL_PORT } from "./global-setup";
import { signIn, waitForHold } from "./helpers";

// Runs against the server with card payments on (STRIPE_SECRET_KEY set), using the stand-in Stripe.
test("fan pays by card on Stripe, can go back once, and gets tickets and a receipt", async ({ page }) => {
  await signIn(page, "bilal@seatsense.demo", "/events/stand-up-late-night-laughs?group=2");
  await waitForHold(page);
  await page.getByTestId("hold-button").click();
  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  await expect(page.getByText("You'll pay on Stripe's secure page.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Split the bill/ })).toBeDisabled();
  const total = (await page.getByTestId("pay-full").textContent())!.match(/\$[\d,.]+/)![0];

  // Go to Stripe, change your mind, come back with the seats still yours.
  await page.getByTestId("pay-full").click();
  await expect(page.getByTestId("stripe-amount")).toHaveText(total);
  await page.getByTestId("stripe-back").click();
  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();

  // Pay for real this time.
  await page.getByTestId("pay-full").click();
  await page.getByTestId("stripe-pay").click();
  await expect(page).toHaveURL(/\/tickets$/);
  await expect(page.getByTestId("ticket").filter({ hasText: "Late Night Laughs" }).first()).toBeVisible(); // /tickets only follows a confirmed payment

  await expect
    .poll(async () => {
      const mails = (await (await fetch(`http://127.0.0.1:${MAIL_PORT}/all`)).json()) as { to: string[]; subject: string; text: string }[];
      return mails.find((m) => m.to[0] === "bilal@seatsense.demo" && m.subject.startsWith("Your tickets for"))?.text;
    })
    .toContain(`Total paid: ${total}`);
});
