"use server";

import { after } from "next/server";
import { deliverOutbox, nudgeShare } from "@seatsense/core";
import { baseUrl } from "@/lib/base-url";
import { requireViewer } from "@/lib/session";

/**
 * Reminds every friend who hasn't paid. With an SMS provider connected the texts go out right after
 * the response (no cron needed on the free plan); otherwise the fan gets sms: links to send themselves.
 */
export async function nudgeAction(splitId: string, shareIds: string[]) {
  const viewer = await requireViewer(`/split/${splitId}`);
  const base = await baseUrl();
  const out: { id: string; sms: string; queued: boolean }[] = [];
  for (const id of shareIds.slice(0, 10)) out.push({ id, ...(await nudgeShare(id, viewer.userId, base)) });
  if (out.some((o) => o.queued)) after(() => deliverOutbox().then(() => undefined));
  return out;
}
