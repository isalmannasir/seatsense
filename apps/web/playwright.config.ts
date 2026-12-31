import { execSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Throwaway wallet credentials so both wallet buttons can be tested (SS-23): a self-signed
// certificate stands in for Apple's, and a fresh RSA key for the Google service account.
function walletEnv() {
  const dir = mkdtempSync(path.join(tmpdir(), "ss-wallet-"));
  const cert = (name: string) => {
    execSync(`openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=${name}" -keyout ${dir}/${name}.key -out ${dir}/${name}.pem`, { stdio: "ignore" });
    return { cert: readFileSync(`${dir}/${name}.pem`, "utf8"), key: readFileSync(`${dir}/${name}.key`, "utf8") };
  };
  const pass = cert("pass"), wwdr = cert("wwdr");
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const sa = { client_email: "wallet@seatsense-e2e.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) };
  return {
    APPLE_PASS_TYPE_ID: "pass.test.seatsense",
    APPLE_TEAM_ID: "TEAM123456",
    APPLE_PASS_CERT: Buffer.from(pass.cert).toString("base64"),
    APPLE_PASS_KEY: Buffer.from(pass.key).toString("base64"),
    APPLE_WWDR_CERT: Buffer.from(wwdr.cert).toString("base64"),
    GOOGLE_WALLET_ISSUER_ID: "3388000000099999999",
    GOOGLE_WALLET_SERVICE_ACCOUNT: Buffer.from(JSON.stringify(sa)).toString("base64"),
  };
}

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
  // Made once and passed to worker processes through the environment, so every process agrees.
  ...(JSON.parse((process.env["SS_WALLET_ENV"] ??= JSON.stringify(walletEnv()))) as Record<string, string>),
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
