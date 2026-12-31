import { expect, test } from "@playwright/test";
import { MAIL_PORT } from "./global-setup";
import { signIn, waitForHold } from "./helpers";
import { resetRateLimits, sql } from "./sql";

test("a fan joins the waitlist for a sold-out show and is emailed when a seat comes back", async ({ page, browser }) => {
  await resetRateLimits();
  // Sell out Unplugged Sessions except one seat.
  const [keep] = await sql<{ id: string; eventId: string }>(
    `SELECT s.id, s."eventId" FROM "EventSeat" s JOIN "Event" e ON e.id = s."eventId" WHERE e.slug = 'unplugged-sessions' AND s.status = 'AVAILABLE' LIMIT 1`,
  );
  await sql(`UPDATE "EventSeat" SET status = 'SOLD', "holdId" = NULL, "heldUntil" = NULL WHERE "eventId" = $1 AND status <> 'SOLD' AND id <> $2`, [keep!.eventId, keep!.id]);

  // Sana takes the last seat.
  const sana = await (await browser.newContext()).newPage();
  await signIn(sana, "sana@seatsense.demo", "/events/unplugged-sessions?group=1");
  await waitForHold(sana);

  await signIn(page, "hamza@seatsense.demo", "/events/unplugged-sessions?group=1");
  const panel = page.getByTestId("waitlist");
  await expect(panel).toContainText("Sold out");
  await panel.getByTestId("waitlist-join").click();
  await expect(panel).toContainText("You're on the waitlist for 1.");
  await page.reload();
  await expect(page.getByTestId("waitlist-leave")).toBeVisible();

  // Sana’s hold runs out; the next page view frees the seat and tells Hamza.
  await sql(`UPDATE "EventSeat" SET "heldUntil" = NOW() - interval '1 second' WHERE id = $1`, [keep!.id]);
  await page.reload();
  await expect(page.getByTestId("waitlist")).toHaveCount(0);
  await expect
    .poll(async () => {
      const mails = (await (await fetch(`http://127.0.0.1:${MAIL_PORT}/all`)).json()) as { to: string[]; subject: string }[];
      return mails.find((m) => m.to[0] === "hamza@seatsense.demo" && m.subject.startsWith("Seats are back"))?.subject;
    })
    .toBe("Seats are back for Unplugged Sessions");
});
