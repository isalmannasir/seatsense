"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cancelEvent, db, emailConnected, InvalidInputError, sendEventNotices, updateEvent, type EventEdit } from "@seatsense/core";
import { requireOrganiser } from "@/lib/organiser";

export type EditState = { error?: string; saved?: string };

/** The organisation that owns this event, if the viewer belongs to it. */
async function ownerOrg(eventId: string) {
  const viewer = await requireOrganiser(`/organiser/events/${eventId}/edit`);
  const event = await db().event.findFirst({ where: { id: eventId, organisationId: { in: viewer.organisationIds } }, select: { organisationId: true } });
  return event?.organisationId ?? null;
}

export async function updateEventAction(eventId: string, input: EventEdit): Promise<EditState> {
  const orgId = await ownerOrg(eventId);
  if (!orgId) return { error: "That event isn't yours." };
  try {
    const { changes } = await updateEvent(orgId, eventId, input);
    revalidatePath(`/organiser/events/${eventId}`, "layout");
    if (!changes.length) return { saved: "Saved." };
    after(() => sendEventNotices(eventId, "changed", changes));
    return { saved: emailConnected() ? "Saved. Fans with tickets are being emailed about the change." : "Saved. Email isn't connected yet, so fans weren't told about the change." };
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  }
}

export async function cancelEventAction(eventId: string, reason: string, confirm: string): Promise<EditState> {
  if (confirm.trim().toUpperCase() !== "CANCEL") return { error: "Type CANCEL to confirm." };
  const orgId = await ownerOrg(eventId);
  if (!orgId) return { error: "That event isn't yours." };
  try {
    await cancelEvent(orgId, eventId, reason);
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  }
  after(() => sendEventNotices(eventId, "cancelled"));
  revalidatePath("/", "layout");
  redirect(`/organiser/events/${eventId}/sales`);
}
