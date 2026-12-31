import { expect, test } from "@playwright/test";
import { MAIL_PORT } from "./global-setup";
import { signIn, waitForHold } from "./helpers";

test("an organiser makes a promo code and a fan pays less with it", async ({ page, browser }) => {
  const org = await (await browser.newContext()).newPage();
  await signIn(org, "organiser@seatsense.demo", "/organiser");
  await org.getByRole("link", { name: /Hawks vs Comets/ }).click();
  await org.getByRole("link", { name: "Promo codes" }).click();
  await org.getByLabel("Code").fill("hoops20");
  await org.getByLabel("Amount").fill("20");
  await org.getByTestId("create-promo").click();
  await expect(org.getByTestId("promo-row")).toContainText("HOOPS20");
  await expect(org.getByTestId("promo-row")).toContainText("20% off · used 0");

  await signIn(page, "danish@seatsense.demo", "/events/hawks-vs-comets-city-derby?group=1");
  await waitForHold(page);
  await page.getByTestId("hold-button").click();
  await page.getByTestId("promo-open").click();
  await page.getByLabel("Promo code").fill("WRONG");
  await page.getByTestId("promo-apply").click();
  await expect(page.getByRole("alert").filter({ hasText: "code" })).toHaveText("That code doesn't work for this event.");
  await page.getByLabel("Promo code").fill("hoops20");
  await page.getByTestId("promo-apply").click();
  await expect(page.getByTestId("promo-applied")).toContainText("HOOPS20");
  const discount = (await page.getByTestId("discount").textContent())!.replace("-", "");
  await page.getByTestId("pay-full").click();
  await expect(page).toHaveURL(/\/tickets$/);

  await expect
    .poll(async () => {
      const mails = (await (await fetch(`http://127.0.0.1:${MAIL_PORT}/all`)).json()) as { to: string[]; text: string }[];
      return mails.find((m) => m.to[0] === "danish@seatsense.demo" && m.text.includes("HOOPS20"))?.text ?? "";
    })
    .toContain(`Code HOOPS20: −${discount}`);
  await org.reload();
  await expect(org.getByTestId("promo-row")).toContainText("used 1");
});
