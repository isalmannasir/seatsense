/**
 * Organiser teams (SS-19b). Admins invite people by email as an admin or as staff. Staff see events
 * and sales and run door check-in; only admins manage the team, create, edit or cancel events, and
 * refund. An invite link works once, for 7 days, and only for the email it was sent to.
 */
import { randomBytes } from "node:crypto";
import { hashToken } from "./auth";
import { db } from "./db";
import { appUrl, emailConnected, sendEmail } from "./email";
import { InvalidInputError } from "./venues";

const INVITE_DAYS = 7;
export type Role = "ADMIN" | "STAFF";

async function assertAdmin(organisationId: string, userId: string) {
  const m = await db().membership.findUnique({ where: { organisationId_userId: { organisationId, userId } } });
  if (m?.role !== "ADMIN") throw new InvalidInputError("Only admins can manage the team.");
}

export async function teamFor(organisationId: string, now = new Date()) {
  const [members, invites] = await Promise.all([
    db().membership.findMany({ where: { organisationId }, include: { user: true }, orderBy: { createdAt: "asc" } }),
    db().invite.findMany({ where: { organisationId, acceptedAt: null, expiresAt: { gt: now } }, orderBy: { createdAt: "asc" } }),
  ]);
  return {
    members: members.map((m) => ({ userId: m.userId, name: m.user.name, email: m.user.email, role: m.role })),
    invites: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, expiresAt: i.expiresAt })),
  };
}

/**
 * Invites someone. Returns the link so the page can show it when email isn't connected
 * (`emailed` says whether it was sent). A new invite to the same email replaces the old one.
 */
export async function inviteMember(organisationId: string, byUserId: string, emailRaw: string, role: Role, now = new Date()) {
  await assertAdmin(organisationId, byUserId);
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new InvalidInputError("Enter a valid email.");
  if (role !== "ADMIN" && role !== "STAFF") throw new InvalidInputError("Pick a role.");
  const already = await db().membership.count({ where: { organisationId, user: { email } } });
  if (already) throw new InvalidInputError("They're already on the team.");
  const token = randomBytes(32).toString("base64url");
  const [org, by] = await Promise.all([
    db().organisation.findUniqueOrThrow({ where: { id: organisationId } }),
    db().user.findUniqueOrThrow({ where: { id: byUserId } }),
  ]);
  await db().$transaction([
    db().invite.deleteMany({ where: { organisationId, email, acceptedAt: null } }),
    db().invite.create({ data: { organisationId, email, role, invitedById: byUserId, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + INVITE_DAYS * 864e5) } }),
  ]);
  const link = `${appUrl()}/invite/${token}`;
  let emailed = false;
  if (emailConnected()) {
    try {
      await sendEmail(email, `${by.name} invited you to ${org.name} on SeatSense`, {
        heading: `Join ${org.name}`,
        paragraphs: [
          `${by.name} invited you to help run ${org.name}'s events on SeatSense as ${role === "ADMIN" ? "an admin" : "staff"}.`,
          role === "ADMIN" ? "Admins manage events, refunds and the team." : "Staff can see events and sales and check tickets at the door.",
        ],
        button: { label: "Accept invite", url: link },
        note: `The link works once, for ${INVITE_DAYS} days, for ${email}. If you weren't expecting this, ignore it.`,
      });
      emailed = true;
    } catch (err) {
      console.error("Invite email failed:", (err as Error).message);
    }
  }
  return { link, emailed };
}

export async function inviteByToken(token: string, now = new Date()) {
  const invite = await db().invite.findUnique({ where: { tokenHash: hashToken(token) }, include: { organisation: true } });
  if (!invite || invite.acceptedAt || invite.expiresAt <= now) return null;
  return invite;
}

/** Joins the team. The signed-in account must use the invited email. */
export async function acceptInvite(token: string, userId: string, now = new Date()) {
  const invite = await inviteByToken(token, now);
  if (!invite) throw new InvalidInputError("This invite has expired or was already used. Ask for a new one.");
  const user = await db().user.findUniqueOrThrow({ where: { id: userId } });
  if (user.email !== invite.email) throw new InvalidInputError(`This invite is for ${invite.email}. Sign in with that email to accept it.`);
  const { count } = await db().invite.updateMany({ where: { id: invite.id, acceptedAt: null }, data: { acceptedAt: now } });
  if (!count) throw new InvalidInputError("This invite was already used.");
  await db().membership.upsert({
    where: { organisationId_userId: { organisationId: invite.organisationId, userId } },
    create: { organisationId: invite.organisationId, userId, role: invite.role },
    update: {},
  });
  return invite.organisation;
}

export async function revokeInvite(organisationId: string, byUserId: string, inviteId: string) {
  await assertAdmin(organisationId, byUserId);
  await db().invite.deleteMany({ where: { id: inviteId, organisationId, acceptedAt: null } });
}

/** Removes someone from the team. The last admin can't be removed. */
export async function removeMember(organisationId: string, byUserId: string, memberUserId: string) {
  await assertAdmin(organisationId, byUserId);
  await db().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Organisation" WHERE id = ${organisationId} FOR UPDATE`;
    const m = await tx.membership.findUnique({ where: { organisationId_userId: { organisationId, userId: memberUserId } } });
    if (!m) return;
    if (m.role === "ADMIN" && (await tx.membership.count({ where: { organisationId, role: "ADMIN" } })) === 1) {
      throw new InvalidInputError("You're the only admin. Invite another admin before leaving.");
    }
    await tx.membership.delete({ where: { id: m.id } });
  });
}
