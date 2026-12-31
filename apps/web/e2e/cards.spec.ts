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

test("a group splits the bill by card: the booker and a friend each pay on Stripe", async ({ page, browser }) => {
  await signIn(page, "bilal@seatsense.demo", "/events/hawks-vs-comets-city-derby?group=2");
  await waitForHold(page);
  await page.getByTestId("hold-button").click();
  await page.getByRole("button", { name: /Split the bill/ }).click();
  await page.locator("input[name=name]").nth(0).fill("Sana Mir");
  await page.getByTestId("start-split").click();

  // The booker pays their own share on Stripe first, then lands on the split page.
  await page.getByTestId("stripe-pay").click();
  await expect(page.getByRole("heading", { name: "Split with friends" })).toBeVisible();
  await expect(page.getByTestId("share").first()).toContainText("Paid");
  await expect(page.getByTestId("share").nth(1)).toContainText("Pending");

  const [link] = await page.evaluate(async () => [...new Set((await (await fetch(location.href)).text()).match(/\/pay\/[A-Za-z0-9_-]{20,}/g) ?? [])]);
  const friend = await browser.newPage();
  await friend.goto(link!);
  await expect(friend.getByText("You'll pay on Stripe's secure page.", { exact: false })).toBeVisible();
  await friend.getByTestId("pay-share").click();
  await friend.getByTestId("stripe-pay").click();
  await expect(friend.getByRole("status")).toContainText("Paid");
  await friend.close();

  await page.reload();
  await expect(page.getByText("Everyone has paid. Your tickets are ready.")).toBeVisible();
});
