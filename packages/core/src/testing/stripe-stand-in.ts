/**
 * A small stand-in for the parts of Stripe's API SeatSense uses, for tests only. It speaks the same
 * HTTP as api.stripe.com (form-encoded requests, JSON responses), serves a fake hosted payment page,
 * and sends signed webhooks, so the real Stripe client and webhook verification are exercised.
 */
import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import Stripe from "stripe";

export type StandInSession = {
  id: string; object: "checkout.session"; url: string; status: "open" | "complete" | "expired"; payment_status: "unpaid" | "paid";
  payment_intent: string | null; client_reference_id: string | null; metadata: Record<string, string>; amount_total: number;
  success_url: string; cancel_url: string; expires_at: number; customer_email: string | null;
};

const readBody = (req: IncomingMessage) =>
  new Promise<string>((ok) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => ok(b));
  });
const newId = (p: string) => `${p}_test_${randomBytes(8).toString("hex")}`;

export class StripeStandIn {
  sessions = new Map<string, StandInSession>();
  refunds: { id: string; payment_intent: string; metadata: Record<string, string>; idempotencyKey: string }[] = [];
  failNext = false;
  base = "";
  private server: Server | null = null;

  constructor(private opts: { webhookUrl?: string; webhookSecret?: string } = {}) {}

  async start(port = 0) {
    this.server = createServer((req, res) => void this.route(req, res));
    await new Promise<void>((ok) => this.server!.listen(port, "127.0.0.1", ok));
    this.base = `http://127.0.0.1:${(this.server.address() as { port: number }).port}`;
    return this;
  }

  private async route(req: IncomingMessage, res: import("node:http").ServerResponse) {
    const url = new URL(req.url ?? "/", "http://x");
    const form = new URLSearchParams(await readBody(req));
    const json = (code: number, v: unknown) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(v));
    const idem = String(req.headers["idempotency-key"] ?? "");
    if (this.failNext && url.pathname.startsWith("/v1/")) {
      this.failNext = false;
      return json(500, { error: { type: "api_error", message: "stand-in failure" } });
    }
    if (req.method === "POST" && url.pathname === "/v1/checkout/sessions") {
      const existing = idem ? [...this.sessions.values()].find((s) => s.metadata["idem"] === idem) : undefined;
      if (existing) return json(200, existing);
      const id = newId("cs");
      const s: StandInSession = {
        id, object: "checkout.session", url: `${this.base}/pay/${id}`, status: "open", payment_status: "unpaid", payment_intent: null,
        client_reference_id: form.get("client_reference_id"), metadata: { ...Object.fromEntries([...form].filter(([k]) => k.startsWith("metadata[")).map(([k, v]) => [k.slice(9, -1), v])), idem },
        amount_total: Number(form.get("line_items[0][price_data][unit_amount]")) * Number(form.get("line_items[0][quantity]") ?? 1),
        success_url: form.get("success_url") ?? "", cancel_url: form.get("cancel_url") ?? "", expires_at: Number(form.get("expires_at")), customer_email: form.get("customer_email"),
      };
      if (s.expires_at - Date.now() / 1000 < 30 * 60 - 5) return json(400, { error: { type: "invalid_request_error", message: "expires_at must be at least 30 minutes away" } });
      this.sessions.set(id, s);
      return json(200, s);
    }
    const m = /^\/v1\/checkout\/sessions\/([^/]+)(\/expire)?$/.exec(url.pathname);
    if (m) {
      const s = this.sessions.get(m[1]!);
      if (!s) return json(404, { error: { type: "invalid_request_error", message: "No such checkout.session" } });
      if (m[2] && req.method === "POST") {
        if (s.status !== "open") return json(400, { error: { type: "invalid_request_error", message: "Only open sessions can be expired" } });
        s.status = "expired";
      }
      return json(200, s);
    }
    if (req.method === "POST" && url.pathname === "/v1/refunds") {
      const again = idem ? this.refunds.find((r) => r.idempotencyKey === idem) : undefined;
      if (again) return json(200, { ...again, object: "refund", status: "succeeded" });
      const r = { id: newId("re"), payment_intent: form.get("payment_intent") ?? "", metadata: Object.fromEntries([...form].filter(([k]) => k.startsWith("metadata[")).map(([k, v]) => [k.slice(9, -1), v])), idempotencyKey: idem };
      this.refunds.push(r);
      return json(200, { ...r, object: "refund", status: "succeeded" });
    }
    const pay = /^\/pay\/([^/]+)$/.exec(url.pathname);
    if (pay) {
      const s = this.sessions.get(pay[1]!);
      if (!s) return res.writeHead(404).end("no session");
      if (req.method === "POST") {
        await this.pay(s.id);
        return res.writeHead(303, { location: s.success_url }).end();
      }
      return res.writeHead(200, { "content-type": "text/html" }).end(
        `<!doctype html><title>Stripe test checkout</title><h1>Test checkout</h1><p data-testid="stripe-amount">$${(s.amount_total / 100).toFixed(2)}</p>` +
          `<form method="post"><button data-testid="stripe-pay">Pay</button></form><a href="${s.cancel_url}" data-testid="stripe-back">Back</a>`,
      );
    }
    json(404, { error: { type: "invalid_request_error", message: `stand-in has no ${req.method} ${url.pathname}` } });
  }

  /** Marks a session paid, as if the fan completed payment, and sends the signed webhook if one is configured. */
  async pay(sessionId: string, opts: { webhook?: boolean } = {}) {
    const s = this.sessions.get(sessionId)!;
    s.status = "complete";
    s.payment_status = "paid";
    s.payment_intent = newId("pi");
    if (opts.webhook !== false && this.opts.webhookUrl) await this.sendEvent("checkout.session.completed", s);
    return s;
  }

  /** Builds a signed event exactly as Stripe does. */
  signedEvent(type: string, object: unknown, eventId = newId("evt")) {
    const payload = JSON.stringify({ id: eventId, object: "event", type, api_version: "2026-12-16.endive", created: Math.floor(Date.now() / 1000), data: { object } });
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: this.opts.webhookSecret ?? "whsec_test" });
    return { payload, header };
  }

  async sendEvent(type: string, object: unknown) {
    const { payload, header } = this.signedEvent(type, object);
    const res = await fetch(this.opts.webhookUrl!, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": header }, body: payload });
    if (!res.ok) throw new Error(`webhook answered ${res.status}: ${await res.text()}`);
  }

  async stop() {
    await new Promise<void>((ok) => (this.server ? this.server.close(() => ok()) : ok()));
  }
}
