import { expect, test } from "@playwright/test";
import { signIn, waitForHold } from "./helpers";

test("a fan adds a ticket to Apple Wallet or Google Wallet", async ({ page }) => {
  await signIn(page, "hamza@seatsense.demo", "/events/sufi-nights-live?group=1");
  await waitForHold(page);
  await page.getByTestId("hold-button").click();
  await page.getByTestId("pay-full").click();
  await expect(page).toHaveURL(/\/tickets$/);

  const group = page.getByTestId("ticket-group").filter({ hasText: "Sufi Nights Live" }).last();
  const code = (await group.getByTestId("ticket-code").textContent())!.trim();
  await group.getByRole("button", { name: "Add to Wallet" }).click();
  const apple = group.getByRole("link", { name: "Apple Wallet" });
  const google = group.getByRole("link", { name: "Google Wallet" });
  await expect(apple).toHaveAttribute("href", `/api/wallet/apple/${code}`);

  const pass = await page.request.get((await apple.getAttribute("href"))!);
  expect(pass.status()).toBe(200);
  expect(pass.headers()["content-type"]).toBe("application/vnd.apple.pkpass");
  const body = await pass.body();
  expect(body.subarray(0, 4).toString("hex")).toBe("504b0304"); // a zip
  for (const f of ["pass.json", "manifest.json", "signature", "icon.png"]) expect(body.includes(Buffer.from(f))).toBe(true);

  const save = await page.request.get((await google.getAttribute("href"))!, { maxRedirects: 0 });
  expect(save.status()).toBe(303);
  const jwt = save.headers()["location"]!.split("/gp/v/save/")[1]!;
  const claims = JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString());
  expect(claims.payload.eventTicketObjects[0].ticketNumber).toBe(code);

  expect((await page.request.get("/api/wallet/apple/NOT-A-CODE")).status()).toBe(404);
});
