import { expect, test } from "@playwright/test";
import { MAIL_PORT } from "./global-setup";
import { signIn, waitForHold } from "./helpers";

type Mail = { to: string[]; subject: string; text: string };
const allMail = async () => (await fetch(`http://127.0.0.1:${MAIL_PORT}/all`)).json() as Promise<Mail[]>;

const toSana = async (subject: string) => (await allMail()).find((m) => m.subject === subject && m.to[0] === "sana@seatsense.demo");

test("fan gets a receipt; organiser moves the gate, fans are told; then cancels and fans see a refund", async ({ page, browser }) => {
  // A fan books Comedy Open Mic.
  await signIn(page, "sana@seatsense.demo", "/events/comedy-open-mic?group=2");
  await waitForHold(page);
  await page.getByTestId("hold-button").click();
  await page.getByTestId("pay-full").click();
  await expect(page).toHaveURL(/\/tickets$/);
  await expect(page.getByTestId("ticket").filter({ hasText: "Comedy Open Mic" })).toContainText("Scan at Gate 1");
  await expect.poll(async () => (await toSana("Your tickets for Comedy Open Mic"))?.text).toContain("Total paid:");

  // The organiser moves the gate and raises a price.
  const org = await browser.newPage();
  await signIn(org, "organiser@seatsense.demo", "/organiser");
  await org.getByRole("link", { name: /^Comedy Open Mic/ }).click();
  await org.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(org.getByRole("heading", { name: "Edit event" })).toBeVisible();
  await org.getByLabel("Gate").fill("4B");
  await org.getByTestId("edit-tier").first().getByLabel("Price ($)").fill("25");
  await org.getByTestId("save-event").click();
  await expect(org.getByTestId("saved")).toHaveText("Saved. Fans with tickets are being emailed about the change.");
  await expect.poll(async () => (await toSana("Comedy Open Mic has changed"))?.text).toContain("New entry gate: Gate 4B.");

  await page.reload();
  await expect(page.getByTestId("ticket").filter({ hasText: "Comedy Open Mic" })).toContainText("Scan at Gate 4B");

  // Cancelling needs a message and the word CANCEL.
  await org.getByLabel("Message to fans").fill("The venue flooded. Sorry, everyone gets a full refund.");
  await org.getByTestId("cancel-event").click();
  await expect(org.getByRole("alert").filter({ hasText: "CANCEL" })).toHaveText("Type CANCEL to confirm.");
  await org.getByLabel("Type CANCEL to confirm").fill("cancel");
  await org.getByTestId("cancel-event").click();
  await expect(org.getByTestId("cancelled-banner")).toContainText("The venue flooded.");
  await expect.poll(async () => (await toSana("Comedy Open Mic is cancelled"))?.text).toContain("marked for a full refund");

  // The fan sees the refund instead of a QR code, and the event can't be booked.
  await page.reload();
  await expect(page.getByTestId("ticket").filter({ hasText: "Comedy Open Mic" })).toHaveCount(0);
  await expect(page.getByTestId("refund-order")).toContainText("Refund due:");
  await page.goto("/events/comedy-open-mic");
  await expect(page.getByTestId("event-cancelled")).toContainText("This event is cancelled.");

  // The organiser refunds everyone from the sales page, and the fan sees it.
  const panel = org.getByTestId("refunds-panel");
  await expect(panel.getByTestId("refund-row").first()).toBeVisible();
  await panel.getByTestId("refund-all").click();
  await expect(panel.getByRole("status")).toContainText("done.");
  await expect(panel).toContainText("Everyone has been refunded.");
  await page.goto("/tickets");
  await expect(page.getByTestId("refund-order").first()).toContainText("has been refunded.");
});
