import { db } from "./db";
import { e164 } from "./phone";

/**
 * Sends queued text messages through Twilio's Messages API.
 * Docs: https://www.twilio.com/docs/messaging/api/message-resource#create-a-message-resource
 * US numbers need A2P 10DLC registration before carriers deliver them.
 */
export type Sender = { send(to: string, body: string): Promise<void> };

export function smsSender(env: NodeJS.ProcessEnv = process.env): Sender | null {
  const sid = env["TWILIO_ACCOUNT_SID"];
  const token = env["TWILIO_AUTH_TOKEN"];
  const from = env["TWILIO_MESSAGING_SERVICE_SID"];
  if (!sid || !token || !from) return null;
  return {
    async send(to, body) {
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ To: to, MessagingServiceSid: from, Body: body }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`Twilio ${res.status}: ${(await res.text()).slice(0, 300)}`);
    },
  };
}

/** True when automatic text reminders are switched on. */
export const autoRemindersOn = () => smsSender() !== null;

/** Sends up to `limit` pending SMS rows. Without a sender, rows stay PENDING. */
export async function deliverOutbox(limit = 20, sender: Sender | null = smsSender(), countryCode = process.env["APP_PHONE_COUNTRY"] ?? "1") {
  if (!sender) return { sent: 0, failed: 0 };
  const rows = await db().outbox.findMany({ where: { channel: "sms", status: "PENDING" }, orderBy: { createdAt: "asc" }, take: limit });
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    // Claim the row first so two runs never send the same message.
    const claimed = await db().outbox.updateMany({ where: { id: row.id, status: "PENDING" }, data: { status: "SENDING" } });
    if (claimed.count === 0) continue;
    const to = e164(row.to, countryCode);
    try {
      if (!to) throw new Error("No valid phone number");
      await sender.send(to, row.body);
      await db().outbox.update({ where: { id: row.id }, data: { status: "SENT", sentAt: new Date(), error: null } });
      sent++;
    } catch (e) {
      await db().outbox.update({ where: { id: row.id }, data: { status: "FAILED", error: String(e).slice(0, 500) } });
      failed++;
    }
  }
  return { sent, failed };
}
