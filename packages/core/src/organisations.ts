/**
 * Organiser sign-up (SS-19). Anyone with an account can start an organiser account and build venues
 * and events straight away. Nothing goes on sale until a SeatSense admin has checked the organiser is
 * real, because SeatSense takes the card payments (ADR 0005). SeatSense admins are the emails listed
 * in PLATFORM_ADMIN_EMAILS.
 */
import { db } from "./db";
import { appUrl, emailConnected, sendEmail } from "./email";
import { InvalidInputError } from "./venues";

export function platformAdmin(email: string | null | undefined): boolean {
  const list = (process.env["PLATFORM_ADMIN_EMAILS"] ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return Boolean(email) && list.includes(email!.toLowerCase());
}

export async function startOrganisation(userId: string, input: { name: string; website?: string; about?: string }) {
  const name = input.name.trim().slice(0, 80);
  if (name.length < 2) throw new InvalidInputError("Enter your organisation's name.");
  let website = input.website?.trim() || null;
  if (website) {
    if (!/^https?:\/\//i.test(website)) website = `https://${website}`;
    try {
      website = new URL(website).toString();
    } catch {
      throw new InvalidInputError("That website address doesn't look right.");
    }
  }
  const about = input.about?.trim().slice(0, 600) || null;
  if (!about) throw new InvalidInputError("Tell us a little about the events you run.");
  const waiting = await db().membership.count({ where: { userId, role: "ADMIN", organisation: { approvedAt: null } } });
  if (waiting) throw new InvalidInputError("You already have an organiser account waiting for approval.");
  const org = await db().organisation.create({ data: { name, website, about, memberships: { create: { userId, role: "ADMIN" } } } });
  await tellPlatformAdmins(org.id);
  return org;
}

async function tellPlatformAdmins(organisationId: string) {
  const to = (process.env["PLATFORM_ADMIN_EMAILS"] ?? "").split(",").map((e) => e.trim()).filter(Boolean);
  if (!to.length || !emailConnected()) return;
  const org = await db().organisation.findUniqueOrThrow({ where: { id: organisationId }, include: { memberships: { include: { user: true } } } });
  const owner = org.memberships[0]!.user;
  for (const addr of to) {
    await sendEmail(addr, `New organiser to approve: ${org.name}`, {
      heading: "A new organiser signed up",
      paragraphs: [`${owner.name} (${owner.email}) started an organiser account. Their events won't go on sale until you approve it.`],
      rows: [["Organisation", org.name], ["Website", org.website ?? "None given"], ["About", org.about ?? ""]],
      button: { label: "Review organisers", url: `${appUrl()}/admin/organisers` },
      note: "You get this because your email is a SeatSense admin.",
    }).catch((err) => console.error("Couldn't email a SeatSense admin:", (err as Error).message));
  }
}

export async function organisationsFor(userId: string) {
  const ms = await db().membership.findMany({ where: { userId }, include: { organisation: true }, orderBy: { createdAt: "asc" } });
  return ms.map((m) => ({ id: m.organisationId, name: m.organisation.name, role: m.role, approved: Boolean(m.organisation.approvedAt) }));
}

export async function pendingOrganisers() {
  return db().organisation.findMany({
    where: { approvedAt: null },
    include: { memberships: { where: { role: "ADMIN" }, include: { user: true } }, _count: { select: { events: true } } },
    orderBy: { createdAt: "asc" },
  });
}

/** Approves an organiser and tells its admins. Returns false if it was already approved. */
export async function approveOrganisation(organisationId: string, now = new Date()): Promise<boolean> {
  const { count } = await db().organisation.updateMany({ where: { id: organisationId, approvedAt: null }, data: { approvedAt: now } });
  if (!count) return false;
  if (emailConnected()) {
    const org = await db().organisation.findUniqueOrThrow({ where: { id: organisationId }, include: { memberships: { where: { role: "ADMIN" }, include: { user: true } } } });
    for (const m of org.memberships) {
      await sendEmail(m.user.email, `${org.name} is approved on SeatSense`, {
        heading: "You're approved",
        paragraphs: [`Hi ${m.user.name},`, `${org.name} can now sell tickets on SeatSense. Events you've created are on sale now.`],
        button: { label: "Open your dashboard", url: `${appUrl()}/organiser` },
        note: "Questions? Reply to info@nexlsolutions.com.",
      }).catch((err) => console.error("Couldn't send the approval email:", (err as Error).message));
    }
  }
  return true;
}
