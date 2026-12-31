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
  RESEND_API_URL: "http://127.0.0.1:3199",
};

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: process.env["CI"] ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "off", ...devices["Desktop Chrome"], viewport: { width: 1600, height: 1000 } },
  webServer: [{ command: `pnpm exec next start -p ${PORT}`, url: `http://127.0.0.1:${PORT}/api/health`, env, reuseExistingServer: false, timeout: 60_000 }],
});
