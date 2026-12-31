"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { signIn, signOut, signUpAndSignIn } from "@seatsense/core";
import { safeNext, SESSION_COOKIE, setSessionCookie } from "@/lib/session";

export type AuthState = { error?: string };

export async function signInAction(_: AuthState, form: FormData): Promise<AuthState> {
  const token = await signIn(String(form.get("email") ?? ""), String(form.get("password") ?? ""));
  if (!token) return { error: "That email and password don't match." };
  await setSessionCookie(token);
  redirect(safeNext(form.get("next")));
}

export async function signUpAction(_: AuthState, form: FormData): Promise<AuthState> {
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
