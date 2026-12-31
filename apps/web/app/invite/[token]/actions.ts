"use server";

import { redirect } from "next/navigation";
import { acceptInvite, InvalidInputError } from "@seatsense/core";
import { requireViewer } from "@/lib/session";

export async function acceptInviteAction(token: string): Promise<{ error?: string }> {
  const viewer = await requireViewer(`/invite/${token}`);
  try {
    await acceptInvite(token, viewer.userId);
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  }
  redirect("/organiser");
}
