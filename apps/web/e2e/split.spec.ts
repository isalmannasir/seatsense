import { expect, test } from "@playwright/test";
import { signIn, waitForHold } from "./helpers";

test("split the bill: friends pay from their links, then tickets are issued", async ({ page, browser }) => {
  await signIn(page, "ayesha@seatsense.demo");
  await page.goto("/events/unplugged-sessions?group=3");
  await waitForHold(page);
  await page.getByTestId("hold-button").click();
  await page.getByRole("button", { name: /Split the bill/ }).click();
  const names = page.locator("input[name=name]");
  await names.nth(0).fill("Bilal Qureshi");
  await names.nth(1).fill("Sana Mir");
  await page.locator("input[name=phone]").nth(0).fill("(212) 555-0177");
  await page.getByTestId("start-split").click();

  await expect(page.getByRole("heading", { name: "Split with friends" })).toBeVisible();
  await expect(page.getByTestId("share")).toHaveCount(3);
  await expect(page.getByTestId("share").first()).toContainText("Paid");
  await expect(page.getByText(/Seats held for Bilal and Sana for \d+:\d\d/)).toBeVisible();
  await page.getByTestId("nudge").click();
  // No SMS provider in tests: the page offers a text link per friend instead of claiming it sent one.
  const manual = page.getByTestId("manual-reminders").getByRole("link");
  await expect(manual).toHaveCount(2);
  await expect(manual.first()).toHaveAttribute("href", /^sms:\+12125550177\?&body=/);

  // Friends pay from their links (taken from the page's copy action data)
  const links = await page.evaluate(async () => {
    const res = await fetch(location.href);
    const html = await res.text();
    return [...new Set(html.match(/\/pay\/[A-Za-z0-9_-]{20,}/g) ?? [])];
  });
  expect(links).toHaveLength(2);
  for (const link of links) {
    const friend = await browser.newPage();
    await friend.goto(link);
    await expect(friend.getByRole("heading", { name: "Pay your share" })).toBeVisible();
    await friend.getByTestId("pay-share").click();
    await expect(friend.getByRole("status")).toContainText("Paid");
    await friend.close();
  }

  await page.reload();
  await expect(page.getByText("Everyone has paid. Your tickets are ready.")).toBeVisible();
  await page.getByRole("link", { name: "See tickets" }).click();
  await expect(page.getByTestId("ticket").filter({ hasText: "Unplugged Sessions" }).filter({ hasText: "3 tickets · Ayesha + 2" })).toHaveCount(1);
});
