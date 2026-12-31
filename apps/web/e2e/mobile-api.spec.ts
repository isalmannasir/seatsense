import { expect, test } from "@playwright/test";
import { PASSWORD } from "./helpers";
import { resetRateLimits } from "./sql";

test("the mobile app signs in with a token, lists tickets and events, and signs out", async ({ request }) => {
  await resetRateLimits();
  expect((await request.get("/api/mobile/tickets")).status()).toBe(401);
  expect((await request.post("/api/mobile/session", { data: { email: "zara@seatsense.demo", password: "wrong password" } })).status()).toBe(401);

  const res = await request.post("/api/mobile/session", { data: { email: "Zara@SeatSense.demo", password: PASSWORD } });
  expect(res.status()).toBe(200);
  expect(res.headers()["set-cookie"]).toBeUndefined();
  const { token, name } = (await res.json()) as { token: string; name: string };
  expect(name).toBe("Zara Ahmed");
  const auth = { authorization: `Bearer ${token}` };

  const tickets = (await (await request.get("/api/mobile/tickets", { headers: auth })).json()) as { tickets: { title: string; codes: { code: string; qr: string }[] }[] };
  expect(Array.isArray(tickets.tickets)).toBe(true);
  for (const g of tickets.tickets) for (const c of g.codes) expect(c.qr).toContain(c.code);

  const events = (await (await request.get("/api/mobile/events?q=live%20music")).json()) as { events: { title: string; url: string }[] };
  expect(events.events.length).toBeGreaterThan(0);
  expect(events.events[0]!.url).toMatch(/\/events\//);

  expect((await request.delete("/api/mobile/session", { headers: auth })).status()).toBe(204);
  expect((await request.get("/api/mobile/session", { headers: auth })).status()).toBe(401);
});
