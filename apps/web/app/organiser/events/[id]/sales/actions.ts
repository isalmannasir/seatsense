"use server";

import { revalidatePath } from "next/cache";
import { refund, refundAll, RefundFailedError, type RefundKind } from "@seatsense/core";
import { requireOrganiser } from "@/lib/organiser";

export type RefundState = { error?: string; done?: string };

export async function refundOneAction(eventId: string, kind: RefundKind, id: string): Promise<RefundState> {
  const viewer = await requireOrganiser(`/organiser/events/${eventId}/sales`);
  try {
    const ok = await refund(kind, id, viewer.organisationIds);
    revalidatePath(`/organiser/events/${eventId}/sales`);
    return ok ? { done: "Refunded." } : { error: "That one was already refunded." };
  } catch (e) {
    if (e instanceof RefundFailedError) return { error: e.message };
    throw e;
  }
}

export async function refundAllAction(eventId: string): Promise<RefundState> {
  const viewer = await requireOrganiser(`/organiser/events/${eventId}/sales`);
  const { refunded, failed } = await refundAll(eventId, viewer.organisationIds);
  revalidatePath(`/organiser/events/${eventId}/sales`);
  const n = (k: number) => `${k} refund${k === 1 ? "" : "s"}`;
  return failed ? { error: `${n(refunded)} done. ${n(failed)} didn't go through, so try those again in a moment.` } : { done: `${n(refunded)} done.` };
}
