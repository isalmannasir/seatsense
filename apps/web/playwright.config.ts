import { defineConfig, devices } from "@playwright/test";

// End-to-end tests: the production build against a real Postgres seeded with demo data.
// No AI_SERVICE_URL is set, so search uses the rule parser and every run is free and repeatable.
const PORT = 3100;
const env = {
  DATABASE_URL: process.env["DATABASE_URL"] ?? "postgresql://ss:ss@localhost:5432/seatsense",
  PORT: String(PORT),
  PUBLIC_BASE_URL: `http://127.0.0.1:${PORT}`,
  // Password reset emails go to the stand-in mail server started in global-setup.ts.
  RESEND_API_KEY: "re_test",
  EMAIL_DOMAIN: "mail.test",
  PLATFORM_ADMIN_EMAILS: "organiser@seatsense.demo",
  RESEND_API_URL: "http://127.0.0.1:3199",
};

// A second server with card payments switched on, talking to the stand-in Stripe from global-setup.ts.
const CARD_PORT = 3101;
export const STRIPE_PORT = 3198;
const cardEnv = {
  ...env,
  PORT: String(CARD_PORT),
  PUBLIC_BASE_URL: `http://127.0.0.1:${CARD_PORT}`,
  STRIPE_SECRET_KEY: "sk_test_e2e",
  STRIPE_WEBHOOK_SECRET: "whsec_e2e",
  STRIPE_API_URL: `http://127.0.0.1:${STRIPE_PORT}`,
};

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: process.env["CI"] ? [["list"], ["html", { open: "never" }]] : "list",
  // Two servers start together, so the first pages can be slow on a busy machine.
  expect: { timeout: 10_000 },
  use: { trace: "off", ...devices["Desktop Chrome"], viewport: { width: 1600, height: 1000 } },
  projects: [
    { name: "test-mode", testIgnore: /cards\.spec\.ts/, use: { baseURL: `http://127.0.0.1:${PORT}` } },
    { name: "cards", testMatch: /cards\.spec\.ts/, use: { baseURL: `http://127.0.0.1:${CARD_PORT}` } },
  ],
  webServer: [
    { command: `pnpm exec next start -p ${PORT}`, url: `http://127.0.0.1:${PORT}/api/health`, env, reuseExistingServer: false, timeout: 60_000 },
    { command: `pnpm exec next start -p ${CARD_PORT}`, url: `http://127.0.0.1:${CARD_PORT}/api/health`, env: cardEnv, reuseExistingServer: false, timeout: 60_000 },
  ],
});
