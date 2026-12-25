import { randomBytes } from "node:crypto";
import { hashPassword, hashToken } from "./auth";
import { db } from "./db";
import { appUrl, sendEmail } from "./email";

const RESET_HOURS = 1;

/** Emails a reset link if the account exists. Callers must show the same message either way. */
export async function requestPasswordReset(emailRaw: string, now = new Date()): Promise<void> {
  const user = await db().user.findUnique({ where: { email: emailRaw.trim().toLowerCase() } });
  if (!user) return;
  const token = randomBytes(32).toString("base64url");
  // A new link replaces any older one.
  await db().$transaction([
    db().passwordReset.deleteMany({ where: { userId: user.id } }),
    db().passwordReset.create({ data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + RESET_HOURS * 3600e3) } }),
  ]);
  await sendEmail(user.email, "Reset your SeatSense password", {
    heading: "Choose a new password",
    paragraphs: [`Hi ${user.name},`, "We got a request to reset your SeatSense password. The link works once, for one hour."],
    button: { label: "Choose a new password", url: `${appUrl()}/reset?token=${token}` },
    note: "If you didn't ask for this, ignore this email. Your password stays the same.",
  });
}

/** Sets the new password and signs the account out everywhere. Returns the email, or null for a bad or used link. */
export async function resetPassword(token: string, password: string, now = new Date()): Promise<string | null> {
  const passwordHash = await hashPassword(password); // checks the length before the link is used up
  const where = { tokenHash: hashToken(token), expiresAt: { gt: now } };
  const found = await db().passwordReset.findFirst({ where, select: { userId: true } });
  if (!found) return null;
  // Two clicks at once can't both win.
  const { count } = await db().passwordReset.deleteMany({ where });
  if (count !== 1) return null;
  const [user] = await db().$transaction([
    db().user.update({ where: { id: found.userId }, data: { passwordHash } }),
    db().session.deleteMany({ where: { userId: found.userId } }),
  ]);
  return user.email;
}
