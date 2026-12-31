"use server";

import { after } from "next/server";
import { HoldExpiredError, payShare, sendReceipt } from "@seatsense/core";

export async function payShareAction(token: string): Promise<{ ok: boolean; complete?: boolean; error?: string }> {
  try {
    const r = await payShare(token);
    if (r.complete) after(() => sendReceipt(r.orderId));
    return { ok: true, complete: r.complete };
  } catch (e) {
    if (e instanceof HoldExpiredError) return { ok: false, error: "Time ran out on this split, so the seats went back on sale." };
    if (e instanceof Error && e.message.includes("not valid")) return { ok: false, error: e.message };
    throw e;
  }
}
