"use server";

import { revalidatePath } from "next/cache";
import { InvalidInputError, inviteMember, removeMember, revokeInvite, type Role } from "@seatsense/core";
import { requireAdmin } from "@/lib/organiser";

export type TeamState = { error?: string; link?: string; emailed?: boolean; email?: string };

const guard = async <T,>(fn: (orgId: string, userId: string) => Promise<T>): Promise<T | { error: string }> => {
  const viewer = await requireAdmin("/organiser/team");
  try {
    return await fn(viewer.adminOrgIds[0]!, viewer.userId);
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  } finally {
    revalidatePath("/organiser/team");
  }
};

export async function inviteAction(email: string, role: Role): Promise<TeamState> {
  return guard(async (org, me) => ({ ...(await inviteMember(org, me, email, role)), email }));
}
export async function revokeAction(inviteId: string): Promise<TeamState> {
  return guard(async (org, me) => (await revokeInvite(org, me, inviteId), {}));
}
export async function removeAction(userId: string): Promise<TeamState> {
  return guard(async (org, me) => (await removeMember(org, me, userId), {}));
}
