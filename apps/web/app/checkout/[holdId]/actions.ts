"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { checkoutFull, checkoutSplit, HoldExpiredError, paymentsLive, PaymentsUnavailableError, sendReceipt, startCardCheckout } from "@seatsense/core";
import { requireViewer } from "@/lib/session";

export type CheckoutState = { error?: string };

export async function payFullAction(holdId: string): Promise<CheckoutState> {
  const viewer = await requireViewer(`/checkout/${holdId}`);
  let stripeUrl: string | null = null;
  try {
    if (paymentsLive()) {
      stripeUrl = (await startCardCheckout({ holdId, userId: viewer.userId })).url;
    } else {
      const order = await checkoutFull({ holdId, userId: viewer.userId });
      after(() => sendReceipt(order.id));
    }
  } catch (e) {
    if (e instanceof HoldExpiredError || e instanceof PaymentsUnavailableError) return { error: e.message };
    throw e;
  }
  redirect(stripeUrl ?? "/tickets");
}

export async function splitAction(holdId: string, _: CheckoutState, form: FormData): Promise<CheckoutState> {
  const viewer = await requireViewer(`/checkout/${holdId}`);
  if (paymentsLive()) return { error: "Splitting the bill by card isn't switched on yet. Pay for everyone, or ask friends to pay you back." };
  const names = form.getAll("name").map(String);
  const phones = form.getAll("phone").map(String);
  if (names.some((n) => !n.trim())) return { error: "Add a name for every friend" };
  let splitId: string;
  try {
    const { split } = await checkoutSplit({ holdId, userId: viewer.userId, friends: names.map((name, i) => ({ name, phone: phones[i] })) });
    splitId = split.id;
  } catch (e) {
    if (e instanceof HoldExpiredError) return { error: e.message };
    if (e instanceof Error && e.message.startsWith("Add ")) return { error: e.message };
    throw e;
  }
  redirect(`/split/${splitId}`);
}
