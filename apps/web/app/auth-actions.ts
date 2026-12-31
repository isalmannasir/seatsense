"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { after } from "next/server";
import { allow, emailConnected, LIMITS, requestPasswordReset, resetPassword, signIn, signOut, signUpAndSignIn } from "@seatsense/core";
import { clientIp } from "@/lib/client-ip";
import { safeNext, SESSION_COOKIE, setSessionCookie } from "@/lib/session";

export type AuthState = { error?: string };

const TOO_MANY = "Too many attempts. Wait a few minutes and try again.";

export async function signInAction(_: AuthState, form: FormData): Promise<AuthState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const ip = await clientIp();
  if (!(await allow(`signin:ip:${ip}`, ...LIMITS.signInPerIp)) || !(await allow(`signin:email:${email}`, ...LIMITS.signInPerEmail))) return { error: TOO_MANY };
  const token = await signIn(email, String(form.get("password") ?? ""));
  if (!token) return { error: "That email and password don't match." };
  await setSessionCookie(token);
  redirect(safeNext(form.get("next")));
}

export async function signUpAction(_: AuthState, form: FormData): Promise<AuthState> {
  if (!(await allow(`signup:ip:${await clientIp()}`, ...LIMITS.signUpPerIp))) return { error: TOO_MANY };
  try {
    const token = await signUpAndSignIn({
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      password: String(form.get("password") ?? ""),
    });
    await setSessionCookie(token);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg.includes("Unique constraint")) return { error: "There's already an account with that email. Sign in instead." };
    return { error: msg.startsWith("Password") || msg.startsWith("Enter") ? msg : "Couldn't create your account. Try again." };
  }
  redirect(safeNext(form.get("next")));
}

export async function signOutAction() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await signOut(token);
  jar.delete(SESSION_COOKIE);
  redirect("/");
}

export async function forgotAction(_: AuthState, form: FormData): Promise<AuthState> {
  if (!emailConnected()) return { error: "Password reset by email isn't switched on yet. Contact the SeatSense team to reset it." };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!(await allow(`forgot:ip:${await clientIp()}`, ...LIMITS.forgotPerIp))) return { error: TOO_MANY };
  // Same answer, just as fast, whether or not the account exists.
  if (await allow(`forgot:email:${email}`, ...LIMITS.forgotPerEmail)) {
    after(() => requestPasswordReset(email).catch((e) => console.error("Password reset email failed", e)));
  }
  redirect("/forgot?sent=1");
}

export async function resetAction(token: string, _: AuthState, form: FormData): Promise<AuthState> {
  const password = String(form.get("password") ?? "");
  if (password.length < 10) return { error: "Password must be at least 10 characters." };
  const email = await resetPassword(token, password);
  if (!email) return { error: "This link has expired or was already used. Ask for a new one." };
  const session = await signIn(email, password);
  if (session) await setSessionCookie(session);
  redirect("/tickets");
}
