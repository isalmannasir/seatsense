"use server";

import { redirect } from "next/navigation";
import { createEvent, createVenue, InvalidInputError, type NewEvent, type VenueLayout } from "@seatsense/core";
import { requireOrganiser } from "@/lib/organiser";

export type NewEventForm = Omit<NewEvent, "venueId"> & { venueId: string | null; newVenue?: { name: string; layout: VenueLayout } };

export async function createEventAction(form: NewEventForm): Promise<{ error: string }> {
  const viewer = await requireOrganiser("/organiser/events/new");
  const orgId = viewer.organisationIds[0]!;
  let id: string;
  try {
    let venueId = form.venueId;
    if (!venueId) {
      if (!form.newVenue) return { error: "Pick a venue or add a new one." };
      venueId = (await createVenue(orgId, { name: form.newVenue.name, city: process.env["APP_CITY"] || "New York", layout: form.newVenue.layout })).id;
    }
    id = (await createEvent(orgId, { ...form, venueId })).id;
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  }
  redirect(`/organiser/events/${id}/sales`);
}
