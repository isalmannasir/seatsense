import { expect, test } from "@playwright/test";
import { MAIL_PORT } from "./global-setup";
import { signIn } from "./helpers";

test("an organiser invites door staff by email; staff join and can't do admin things", async ({ page, browser }) => {
  await signIn(page, "organiser@seatsense.demo", "/organiser/team");
  await page.getByLabel("Email").fill("dee.door@example.com");
  await page.getByLabel("Role").selectOption("STAFF");
  await page.getByTestId("send-invite").click();
  await expect(page.getByTestId("invite-sent")).toHaveText("Invite emailed to dee.door@example.com.");
  await expect(page.getByTestId("pending-invite")).toContainText("dee.door@example.com");

  const inviteLink = async () => {
    const mails = (await (await fetch(`http://127.0.0.1:${MAIL_PORT}/all`)).json()) as { to: string[]; text: string }[];
    return mails.find((m) => m.to[0] === "dee.door@example.com")?.text.match(/https?:\/\/\S+\/invite\/[\w-]+/)?.[0] ?? "";
  };
  await expect.poll(inviteLink).toMatch(/\/invite\//);
  const link = await inviteLink();

  const dee = await (await browser.newContext()).newPage();
  await dee.goto(new URL(link).pathname);
  await expect(dee.getByRole("heading", { name: "Join Nexl Live Events" })).toBeVisible();
  await dee.getByRole("link", { name: "Create an account" }).click();
  await dee.getByLabel("Name").fill("Dee Door");
  await dee.getByLabel("Email").fill("dee.door@example.com");
  await dee.getByLabel(/Password/).fill("a long password 1");
  await dee.getByRole("button", { name: "Create account" }).click();
  await dee.getByTestId("accept-invite").click();
  await expect(dee.getByRole("heading", { name: "Your events" })).toBeVisible();
  await expect(dee.getByRole("link", { name: "New event" })).toHaveCount(0);
  await dee.goto("/organiser/events/new");
  await expect(dee).toHaveURL(/\/organiser$/);
  await dee.goto("/organiser/team");
  await expect(dee.getByTestId("send-invite")).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId("member").filter({ hasText: "dee.door@example.com" })).toContainText("Staff");
  await page.getByTestId("member").filter({ hasText: "dee.door@example.com" }).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("member").filter({ hasText: "dee.door@example.com" })).toHaveCount(0);
});
