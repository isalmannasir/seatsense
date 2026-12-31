"use server";

import { after } from "next/server";
import { db, EventNotOnSaleError, holdSeats, InvalidInputError, joinWaitlist, leaveWaitlist, notifyWaitlist, releaseHold, SeatsTakenError } from "@seatsense/core";
import { currentViewer } from "@/lib/session";

export type HoldResult = { ok: true; holdId: string; expiresAt: string } | { ok: false; error: string; signIn?: boolean };

export async function holdAction(eventId: string, seatIds: string[]): Promise<HoldResult> {
  const viewer = await currentViewer();
  if (!viewer) return { ok: false, error: "Sign in to hold seats", signIn: true };
  try {
    const hold = await holdSeats({ userId: viewer.userId, eventId, eventSeatIds: seatIds });
    return { ok: true, holdId: hold.id, expiresAt: hold.expiresAt.toISOString() };
  } catch (e) {
    if (e instanceof SeatsTakenError) return { ok: false, error: e.message };
    if (e instanceof EventNotOnSaleError) return { ok: false, error: "Tickets for this event aren't on sale." };
    if (e instanceof Error && e.message.startsWith("Pick between")) return { ok: false, error: e.message };
    throw e;
  }
}

export async function releaseAction(holdId: string): Promise<void> {
  const viewer = await currentViewer();
  if (!viewer) return;
  await releaseHold(holdId, viewer.userId);
  const hold = await db().hold.findUnique({ where: { id: holdId }, select: { eventId: true } });
  if (hold) after(() => notifyWaitlist(hold.eventId));
}

export async function joinWaitlistAction(eventId: string, groupSize: number): Promise<{ error?: string }> {
  const viewer = await currentViewer();
  if (!viewer) return { error: "Sign in to join the waitlist." };
  try {
    await joinWaitlist(eventId, viewer.userId, groupSize);
    return {};
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  }
}

export async function leaveWaitlistAction(eventId: string) {
  const viewer = await currentViewer();
  if (viewer) await leaveWaitlist(eventId, viewer.userId);
}
