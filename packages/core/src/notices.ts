import { db } from "./db";
import { appUrl, emailConnected, sendEmail, type EmailContent } from "./email";
import { ticketHolders, type FanFacingChange } from "./event-admin";
import { fmtDay, fmtMoney, fmtTime } from "./time";

type EventInfo = { title: string; startsAt: Date; doorsAt: Date; gate: string; cancelReason: string | null; venue: { name: string; city: string } };

/** The email a ticket holder gets when the organiser changes the time, gate or name. */
export function changeNotice(e: EventInfo, changes: FanFacingChange[], name: string): EmailContent {
  const lines: string[] = [];
  if (changes.includes("time")) lines.push(`New date and time: ${fmtDay(e.startsAt)} at ${fmtTime(e.startsAt)}, doors ${fmtTime(e.doorsAt)}.`);
  if (changes.includes("gate")) lines.push(`New entry gate: Gate ${e.gate}.`);
  if (changes.includes("title")) lines.push(`The event is now called "${e.title}".`);
  return {
    heading: `${e.title} has changed`,
    paragraphs: [`Hi ${name.split(" ")[0]}, the organiser updated an event you have tickets for.`, ...lines, "Your tickets and seats stay the same."],
    button: { label: "See my tickets", url: `${appUrl()}/tickets` },
    note: `${e.venue.name}, ${e.venue.city}. You're getting this because you bought tickets on SeatSense.`,
  };
}

/** The email a ticket holder gets when the event is cancelled. */
export function cancelNotice(e: EventInfo, total: number, name: string): EmailContent {
  return {
    heading: `${e.title} is cancelled`,
    paragraphs: [
      `Hi ${name.split(" ")[0]}, the organiser cancelled ${e.title} on ${fmtDay(e.startsAt)}.`,
      ...(e.cancelReason ? [`Their message: "${e.cancelReason}"`] : []),
      `Your order of ${fmtMoney(total)} is marked for a full refund. Your tickets no longer work at the gate.`,
    ],
    button: { label: "See my orders", url: `${appUrl()}/tickets` },
    note: `${e.venue.name}, ${e.venue.city}. You're getting this because you bought tickets on SeatSense.`,
  };
}

/**
 * Emails everyone holding tickets. One failed address doesn't stop the rest. Returns how many were sent;
 * 0 with `connected: false` when email isn't set up, so callers never claim a send that didn't happen.
 */
export async function sendEventNotices(eventId: string, kind: "changed" | "cancelled", changes: FanFacingChange[] = []) {
  if (kind === "changed" && changes.length === 0) return { connected: emailConnected(), sent: 0, failed: 0 };
  if (!emailConnected()) return { connected: false, sent: 0, failed: 0 };
  const e = await db().event.findUniqueOrThrow({ where: { id: eventId }, include: { venue: true } });
  const holders = await ticketHolders(eventId);
  const seen = new Set<string>();
  let sent = 0;
  let failed = 0;
  for (const h of holders) {
    if (kind === "changed" && h.status === "REFUND_DUE") continue;
    const key = `${h.email}:${kind === "cancelled" ? h.orderId : ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const content = kind === "changed" ? changeNotice(e, changes, h.name) : cancelNotice(e, h.total, h.name);
    try {
      await sendEmail(h.email, content.heading, content);
      sent++;
    } catch (err) {
      failed++;
      console.error(`notice to order ${h.orderId} failed:`, (err as Error).message);
    }
  }
  return { connected: true, sent, failed };
}
