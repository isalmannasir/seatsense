"use server";

import { revalidatePath } from "next/cache";
import { nudgeShare } from "@seatsense/core";
import { baseUrl } from "@/lib/base-url";
import { requireViewer } from "@/lib/session";

export async function nudgeAction(splitId: string, shareId: string) {
  const viewer = await requireViewer(`/split/${splitId}`);
  await nudgeShare(shareId, viewer.userId, await baseUrl());
  revalidatePath(`/split/${splitId}`);
  return { ok: true };
}
