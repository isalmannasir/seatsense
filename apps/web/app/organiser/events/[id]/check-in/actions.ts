"use server";

import { allow, checkIn, LIMITS, type CheckInResult } from "@seatsense/core";
import { requireOrganiser } from "@/lib/organiser";

export async function checkInAction(eventId: string, scanned: string): Promise<CheckInResult> {
  const viewer = await requireOrganiser(`/organiser/events/${eventId}/check-in`);
  if (!(await allow(`checkin:${viewer.organisationIds[0]}`, ...LIMITS.checkInPerOrg))) {
    return { ok: false, reason: "invalid", detail: "Too many scans this minute. Try again shortly." };
  }
  return checkIn({ scanned: scanned.slice(0, 200), organisationIds: viewer.organisationIds, eventId });
}
