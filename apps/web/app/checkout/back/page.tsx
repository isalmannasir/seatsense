import { redirect } from "next/navigation";
import { abandonCheckout, db } from "@seatsense/core";
import { requireViewer } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The fan pressed back on Stripe: close that payment page and return them to checkout with their seats. */
export default async function CheckoutBack({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order = "" } = await searchParams;
  const viewer = await requireViewer(`/checkout/back?order=${encodeURIComponent(order)}`);
  const holdId = (await db().order.findFirst({ where: { id: order, userId: viewer.userId }, select: { holdId: true } }))?.holdId;
  const result = await abandonCheckout(order, viewer.userId);
  if (result === "paid") redirect("/tickets");
  redirect(result === "reopened" && holdId ? `/checkout/${holdId}` : "/discover");
}
