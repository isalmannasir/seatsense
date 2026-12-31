import { after } from "next/server";
import { db, handleStripeEvent, notifyWaitlist, sendReceipt, verifyStripeEvent } from "@seatsense/core";

export const dynamic = "force-dynamic";

/** Stripe calls this for checkout.session.completed / expired / async_payment_*. Register it in the Stripe dashboard. */
export async function POST(req: Request) {
  const raw = await req.text(); // the exact bytes Stripe signed
  let event;
  try {
    event = verifyStripeEvent(raw, req.headers.get("stripe-signature"));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
  const result = await handleStripeEvent(event);
  if (result === "paid") {
    const s = event.data.object as { metadata?: Record<string, string> | null; client_reference_id?: string | null };
    const orderId = s.metadata?.["orderId"] ?? s.client_reference_id;
    if (orderId && (await db().order.count({ where: { id: orderId, status: "PAID" } }))) after(() => sendReceipt(orderId));
  }
  if (result === "share-complete") {
    const shareId = (event.data.object as { metadata?: Record<string, string> | null }).metadata?.["shareId"];
    const share = shareId ? await db().paymentShare.findUnique({ where: { id: shareId }, include: { split: true } }) : null;
    if (share) after(() => sendReceipt(share.split.orderId));
  }
  if (result === "closed") {
    // An unpaid Stripe page expired and its seats went back on sale.
    const s = event.data.object as { metadata?: Record<string, string> | null; client_reference_id?: string | null };
    const orderId = s.metadata?.["orderId"] ?? s.client_reference_id;
    const order = orderId ? await db().order.findUnique({ where: { id: orderId }, select: { eventId: true } }) : null;
    if (order) after(() => notifyWaitlist(order.eventId));
  }
  return Response.json({ received: true, result });
}
