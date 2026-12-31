"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { HoldExpiredError, payShare, PaymentsUnavailableError, sendReceipt, startShareCheckout } from "@seatsense/core";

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

/** With card payments on: send this person to Stripe for their share. */
export async function payShareByCardAction(token: string): Promise<{ ok: boolean; error?: string }> {
  let url: string | null = null;
  try {
    const r = await startShareCheckout(token);
    if ("paid" in r) return { ok: true };
    url = r.url;
  } catch (e) {
    if (e instanceof HoldExpiredError) return { ok: false, error: "Time ran out on this split, so the seats went back on sale." };
    if (e instanceof PaymentsUnavailableError) return { ok: false, error: e.message };
    if (e instanceof Error && e.message.includes("not valid")) return { ok: false, error: e.message };
    throw e;
  }
  redirect(url);
}
