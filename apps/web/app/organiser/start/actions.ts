"use server";

import { redirect } from "next/navigation";
import { InvalidInputError, startOrganisation } from "@seatsense/core";
import { requireViewer } from "@/lib/session";

export async function startOrganisationAction(input: { name: string; website: string; about: string }): Promise<{ error?: string }> {
  const viewer = await requireViewer("/organiser/start");
  try {
    await startOrganisation(viewer.userId, input);
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  }
  redirect("/organiser");
}
