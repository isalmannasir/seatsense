"use server";

import { redirect } from "next/navigation";
import { acceptTransfer, InvalidInputError } from "@seatsense/core";
import { requireViewer } from "@/lib/session";

export async function acceptTransferAction(token: string): Promise<{ error?: string }> {
  const viewer = await requireViewer(`/transfer/${token}`);
  try {
    await acceptTransfer(token, viewer.userId);
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  }
  redirect("/tickets");
}
