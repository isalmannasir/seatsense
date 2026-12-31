"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { approveOrganisation, platformAdmin } from "@seatsense/core";
import { requireViewer } from "@/lib/session";

export async function approveAction(organisationId: string) {
  const viewer = await requireViewer("/admin/organisers");
  if (!platformAdmin(viewer.email)) notFound();
  await approveOrganisation(organisationId);
  revalidatePath("/admin/organisers");
}
