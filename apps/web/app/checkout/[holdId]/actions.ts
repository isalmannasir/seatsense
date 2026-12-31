"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { applyPromo, checkoutFull, checkoutSplit, db, HoldExpiredError, InvalidInputError, PromoEndedError, removePromo, paymentsLive, PaymentsUnavailableError, sendReceipt, startCardCheckout, startShareCheckout } from "@seatsense/core";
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
    if (e instanceof PromoEndedError) {
      await removePromo(holdId, viewer.userId);
      return { error: e.message };
    }
    throw e;
  }
  redirect(stripeUrl ?? "/tickets");
}

export async function splitAction(holdId: string, _: CheckoutState, form: FormData): Promise<CheckoutState> {
  const viewer = await requireViewer(`/checkout/${holdId}`);
  const names = form.getAll("name").map(String);
  const phones = form.getAll("phone").map(String);
  if (names.some((n) => !n.trim())) return { error: "Add a name for every friend" };
  let splitId: string;
  let stripeUrl: string | null = null;
  try {
    const live = paymentsLive();
    const { split } = await checkoutSplit({ holdId, userId: viewer.userId, friends: names.map((name, i) => ({ name, phone: phones[i] })), ownerPaysByCard: live });
    splitId = split.id;
    if (live) {
      // The booker pays their own share on Stripe first. If Stripe is down, the split page has a button to try again.
      const mine = await db().paymentShare.findFirstOrThrow({ where: { splitId, isOwner: true } });
      const r = await startShareCheckout(mine.token).catch(() => null);
      if (r && "url" in r) stripeUrl = r.url;
    }
  } catch (e) {
    if (e instanceof HoldExpiredError) return { error: e.message };
    if (e instanceof Error && e.message.startsWith("Add ")) return { error: e.message };
    throw e;
  }
  redirect(stripeUrl ?? `/split/${splitId}`);
}

export async function applyPromoAction(holdId: string, code: string): Promise<CheckoutState> {
  const viewer = await requireViewer(`/checkout/${holdId}`);
  try {
    await applyPromo(holdId, viewer.userId, code);
    return {};
  } catch (e) {
    if (e instanceof InvalidInputError) return { error: e.message };
    throw e;
  }
}

export async function removePromoAction(holdId: string) {
  const viewer = await requireViewer(`/checkout/${holdId}`);
  await removePromo(holdId, viewer.userId);
}
