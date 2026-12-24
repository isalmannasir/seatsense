"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { allow, LIMITS, signIn, signOut, signUpAndSignIn } from "@seatsense/core";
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
