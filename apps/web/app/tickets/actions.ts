"use server";

import { revalidatePath } from "next/cache";
import { cancelTransfer, InvalidInputError, offerTransfer } from "@seatsense/core";
import { requireViewer } from "@/lib/session";

export type TransferState = { error?: string; link?: string; emailed?: boolean; email?: string };

export async function sendTicketAction(ticketId: string, email: string): Promise<TransferState> {
  const viewer = await requireViewer("/tickets");
  try {
    const r = await offerTransfer(ticketId, viewer.userId, email);
    revalidatePath("/tickets");
    return { ...r, email: email.trim().toLowerCase() };
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  }
}

export async function cancelSendAction(transferId: string) {
  const viewer = await requireViewer("/tickets");
  await cancelTransfer(transferId, viewer.userId);
  revalidatePath("/tickets");
}
