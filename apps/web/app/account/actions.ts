"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CannotCloseAccountError, closeAccount } from "@seatsense/core";
import { requireViewer, SESSION_COOKIE } from "@/lib/session";

export async function closeAccountAction(password: string, confirm: string): Promise<{ error?: string }> {
  const viewer = await requireViewer("/account");
  if (confirm.trim().toUpperCase() !== "CLOSE") return { error: "Type CLOSE to confirm." };
  try {
    await closeAccount(viewer.userId, password);
  } catch (e) {
    if (e instanceof CannotCloseAccountError) return { error: e.message };
    throw e;
  }
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/signin?closed=1");
}
