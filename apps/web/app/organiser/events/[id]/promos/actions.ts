"use server";

import { revalidatePath } from "next/cache";
import { createPromo, db, InvalidInputError, parseLocal, setPromoActive } from "@seatsense/core";
import { requireAdmin } from "@/lib/organiser";

export type PromoForm = { code: string; kind: "percent" | "amount"; value: string; maxUses: string; endsOn: string };

async function ownerOrg(eventId: string) {
  const viewer = await requireAdmin(`/organiser/events/${eventId}/promos`);
  const e = await db().event.findFirst({ where: { id: eventId, organisationId: { in: viewer.adminOrgIds } }, select: { organisationId: true } });
  return e?.organisationId ?? null;
}

export async function createPromoAction(eventId: string, f: PromoForm): Promise<{ error?: string }> {
  const org = await ownerOrg(eventId);
  if (!org) return { error: "That event isn't yours." };
  const n = Number(f.value);
  try {
    await createPromo(org, eventId, {
      code: f.code,
      percentOff: f.kind === "percent" ? n : null,
      amountOff: f.kind === "amount" ? Math.round(n * 100) : null,
      maxUses: f.maxUses.trim() ? Number(f.maxUses) : null,
      expiresAt: f.endsOn ? parseLocal(f.endsOn, "23:59") : null,
    });
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  }
  revalidatePath(`/organiser/events/${eventId}/promos`);
  return {};
}

export async function togglePromoAction(eventId: string, promoId: string, active: boolean) {
  const org = await ownerOrg(eventId);
  if (org) await setPromoActive(org, promoId, active);
  revalidatePath(`/organiser/events/${eventId}/promos`);
}
