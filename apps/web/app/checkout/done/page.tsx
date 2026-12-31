import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { confirmReturn, sendReceipt } from "@seatsense/core";
import { MobileShell } from "@/components/mobile-shell";
import { requireViewer } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Stripe sends the fan here after paying. Tickets appear as soon as Stripe confirms. */
export default async function CheckoutDone({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order = "" } = await searchParams;
  const viewer = await requireViewer(`/checkout/done?order=${encodeURIComponent(order)}`);
  const state = await confirmReturn(order, viewer.userId);
  if (state === "paid") {
    after(() => sendReceipt(order));
    redirect("/tickets");
  }
  return (
    <MobileShell viewer={viewer} tab="tickets">
      {state === "pending" && <meta httpEquiv="refresh" content="3" />}
      <div className="panel mt-6 p-6 text-center" data-testid="checkout-state">
        {state === "pending" ? (
          <>
            <p className="text-[18px] font-semibold">Confirming your payment…</p>
            <p className="mt-1 text-[14px] text-muted">This usually takes a few seconds. Your seats are held.</p>
          </>
        ) : (
          <>
            <p className="text-[18px] font-semibold">We couldn&rsquo;t confirm this payment</p>
            <p className="mt-1 text-[14px] text-muted">If your card was charged and no tickets appear, the order is marked for a full refund. Check Tickets, or pick seats again.</p>
            <Link href="/tickets" className="btn-grad mt-5 inline-flex h-11 items-center rounded-full px-5 text-[15px] font-semibold">Go to Tickets</Link>
          </>
        )}
      </div>
    </MobileShell>
  );
}
