import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { StripeStandIn } from "../../../packages/core/src/testing/stripe-stand-in";

/** Port of a stand-in for Resend's API: it keeps the emails the app sends, and GET /last returns the newest and GET /all every one. */
export const MAIL_PORT = 3199;

export default async function globalSetup() {
  execSync("pnpm --filter @seatsense/core seed", { stdio: "inherit", env: { ...process.env, DATABASE_URL: process.env["DATABASE_URL"] ?? "postgresql://ss:ss@localhost:5432/seatsense" } });
  const mails: unknown[] = [];
  const server = createServer((req, res) => {
    if (req.method === "POST" && req.url === "/emails") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        mails.push(JSON.parse(body));
        res.writeHead(200, { "content-type": "application/json" }).end('{"id":"test"}');
      });
      return;
    }
    const body = req.url === "/all" ? mails : (mails.at(-1) ?? null);
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
  });
  await new Promise<void>((ok) => server.listen(MAIL_PORT, "127.0.0.1", ok));
  // Stand-in Stripe for the "cards" project: its pay page sends a signed webhook to the card-payments server.
  const stripe = await new StripeStandIn({ webhookUrl: "http://127.0.0.1:3101/api/stripe/webhook", webhookSecret: "whsec_e2e" }).start(3198);
  return async () => {
    await stripe.stop();
    await new Promise<void>((ok) => server.close(() => ok()));
  };
}
