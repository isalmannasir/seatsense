import { expect, test } from "@playwright/test";
import { MAIL_PORT } from "./global-setup";
import { signIn, waitForHold } from "./helpers";

test("a fan sends a ticket to a friend, who accepts it into their own account", async ({ page, browser }) => {
  await signIn(page, "mehak@seatsense.demo", "/events/sufi-nights-live?group=2");
  await waitForHold(page);
  await page.getByTestId("hold-button").click();
  await page.getByTestId("pay-full").click();
  await expect(page).toHaveURL(/\/tickets$/);

  // The order just bought is the newest one for this event, so it comes last.
  const group = () => page.getByTestId("ticket-group").filter({ hasText: "Sufi Nights Live" }).last();
  await expect(group().getByTestId("ticket")).toContainText("2 tickets");
  const panel = group().getByTestId("transfer-panel");
  await panel.getByTestId("transfer-open").click();
  await panel.getByLabel("Friend’s email").fill("noor.e2e@example.com");
  await panel.getByTestId("transfer-send").click();
  await expect(panel.getByTestId("transfer-sent")).toContainText("We emailed noor.e2e@example.com");
  await expect(panel.getByTestId("transfer-pending")).toContainText("noor.e2e@example.com");

  const mailLink = async () => {
    const mails = (await (await fetch(`http://127.0.0.1:${MAIL_PORT}/all`)).json()) as { to: string[]; text: string }[];
    return mails.find((m) => m.to[0] === "noor.e2e@example.com")?.text.match(/https?:\/\/\S+\/transfer\/[\w-]+/)?.[0] ?? "";
  };
  await expect.poll(mailLink).toMatch(/\/transfer\//);

  const noor = await (await browser.newContext()).newPage();
  await noor.goto(new URL(await mailLink()).pathname);
  await expect(noor.getByRole("heading", { name: "Mehak sent you a ticket" })).toBeVisible();
  await noor.getByRole("link", { name: "Create an account" }).click();
  await noor.getByLabel("Name").fill("Noor Ali");
  await noor.getByLabel("Email").fill("noor.e2e@example.com");
  await noor.getByLabel(/Password/).fill("a long password 1");
  await noor.getByRole("button", { name: "Create account" }).click();
  await noor.getByTestId("accept-transfer").click();
  await expect(noor).toHaveURL(/\/tickets$/);
  await expect(noor.getByTestId("ticket").filter({ hasText: "Sufi Nights Live" })).toContainText("1 ticket");

  await page.reload();
  await expect(group().getByTestId("ticket")).toContainText("1 ticket");
  await expect(page.getByTestId("transfer-pending")).toHaveCount(0);
});
