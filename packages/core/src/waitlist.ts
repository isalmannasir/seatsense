/**
 * Sold-out waitlist (SS-21b). A fan who can't find enough seats joins the list with their group
 * size. When seats come back (a hold or split runs out, a Stripe page expires, a fan lets seats go),
 * the people at the front whose group now fits are emailed once, in the order they joined. It's
 * first come, first served from there: the email doesn't reserve seats.
 */
import { db } from "./db";
import { appUrl, emailConnected, sendEmail } from "./email";
import { fmtDay } from "./time";
import { InvalidInputError } from "./venues";

export async function joinWaitlist(eventId: string, userId: string, groupSize: number) {
  if (!Number.isInteger(groupSize) || groupSize < 1 || groupSize > 10) throw new InvalidInputError("Pick a group of 1 to 10.");
  const event = await db().event.findUnique({ where: { id: eventId }, select: { organisationId: true, status: true, startsAt: true } });
  if (!event || event.status !== "ON_SALE" || event.startsAt <= new Date()) throw new InvalidInputError("This event isn't taking a waitlist.");
  return db().waitlistEntry.upsert({
    where: { eventId_userId: { eventId, userId } },
    create: { eventId, userId, organisationId: event.organisationId, groupSize },
    update: { groupSize, notifiedAt: null },
  });
}

export async function leaveWaitlist(eventId: string, userId: string) {
  await db().waitlistEntry.deleteMany({ where: { eventId, userId } });
}

export async function waitlistEntry(eventId: string, userId: string) {
  return db().waitlistEntry.findUnique({ where: { eventId_userId: { eventId, userId } } });
}

export async function waitlistCount(eventId: string) {
  return db().waitlistEntry.count({ where: { eventId, notifiedAt: null } });
}

/** Seats anyone could hold right now. */
const freeSeats = (eventId: string, now: Date) =>
  db().eventSeat.count({ where: { eventId, OR: [{ status: "AVAILABLE" }, { status: "HELD", heldUntil: { lt: now } }] } });

/**
 * Emails waiting fans whose group fits the seats now free. Each person is emailed once. Returns how
 * many were emailed. Without email connected, nobody is marked, so they're told once it is.
 */
export async function notifyWaitlist(eventId: string, now = new Date()): Promise<number> {
  if (!emailConnected()) return 0;
  const waiting = await db().waitlistEntry.findMany({ where: { eventId, notifiedAt: null }, include: { user: true }, orderBy: { createdAt: "asc" }, take: 50 });
  if (!waiting.length) return 0;
  const event = await db().event.findUniqueOrThrow({ where: { id: eventId }, include: { venue: true } });
  if (event.status !== "ON_SALE" || event.startsAt <= now) return 0;
  let free = await freeSeats(eventId, now);
  let sent = 0;
  for (const w of waiting) {
    if (w.groupSize > free) continue;
    // Claim first, so two triggers at once don't email the same person twice.
    const { count } = await db().waitlistEntry.updateMany({ where: { id: w.id, notifiedAt: null }, data: { notifiedAt: now } });
    if (!count) continue;
    try {
      await sendEmail(w.user.email, `Seats are back for ${event.title}`, {
        heading: "Seats just came back",
        paragraphs: [`Hi ${w.user.name},`, `Seats opened up for ${event.title} on ${fmtDay(event.startsAt)} at ${event.venue.name}. They go to whoever holds them first, so be quick.`],
        button: { label: `Find ${w.groupSize} seat${w.groupSize === 1 ? "" : "s"}`, url: `${appUrl()}/events/${event.slug}?group=${w.groupSize}` },
        note: "You joined the waitlist for this event. This is the only email we'll send about it.",
      }, "tickets");
      free -= w.groupSize;
      sent++;
    } catch (err) {
      await db().waitlistEntry.update({ where: { id: w.id }, data: { notifiedAt: null } });
      console.error("Waitlist email failed:", (err as Error).message);
    }
  }
  return sent;
}
