import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const SESSION_DAYS = 30;

export async function hashPassword(password: string): Promise<string> {
  if (password.length < 10) throw new Error("Password must be at least 10 characters");
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltB64, keyB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}

const DUMMY_HASH = `scrypt$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(64).toString("base64")}`;
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Fans sign up with name, email and phone (phone is used for WhatsApp ticket and split messages). */
export async function signUp(input: { email: string; name: string; phone?: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email");
  const name = input.name.trim();
  if (!name) throw new Error("Enter your name");
  const passwordHash = await hashPassword(input.password);
  return db().user.create({ data: { email, name, phone: input.phone?.trim() || null, passwordHash } });
}

async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db().session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5) },
  });
  return token;
}

/** Returns a session token for the cookie, or null on bad credentials. */
export async function signIn(emailRaw: string, password: string): Promise<string | null> {
  const user = await db().user.findUnique({ where: { email: emailRaw.trim().toLowerCase() } });
  if (!user) {
    await verifyPassword(password, DUMMY_HASH); // same cost either way, so timing doesn't reveal accounts
    return null;
  }
  if (!(await verifyPassword(password, user.passwordHash))) return null;
  return createSession(user.id);
}

export async function signUpAndSignIn(input: Parameters<typeof signUp>[0]): Promise<string> {
  const user = await signUp(input);
  return createSession(user.id);
}

export type Viewer = {
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  /** Organisations this user works for as an organiser (admin or staff). */
  organisationIds: string[];
  /** The ones where they're an admin: team, editing, cancelling, refunds and new events. */
  adminOrgIds: string[];
};

export async function viewerFromToken(token: string | undefined): Promise<Viewer | null> {
  if (!token) return null;
  const session = await db().session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { memberships: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  const u = session.user;
  return { userId: u.id, name: u.name, email: u.email, phone: u.phone, organisationIds: u.memberships.map((m) => m.organisationId), adminOrgIds: u.memberships.filter((m) => m.role === "ADMIN").map((m) => m.organisationId) };
}

export async function signOut(token: string): Promise<void> {
  await db().session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1]![0] : "")).toUpperCase() || "?";
}
