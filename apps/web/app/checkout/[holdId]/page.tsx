import { notFound, redirect } from "next/navigation";
import { fmtDay, fmtMoney, fmtTime, holdSummary, paymentsLive } from "@seatsense/core";
import { Cover } from "@/components/cover";
import { FanNav } from "@/components/nav";
import { requireViewer } from "@/lib/session";
import { CheckoutForms } from "./forms";
import { PromoField } from "./promo";

export const dynamic = "force-dynamic";

export default async function CheckoutPage({ params }: { params: Promise<{ holdId: string }> }) {
  const { holdId } = await params;
  const viewer = await requireViewer(`/checkout/${holdId}`);
  const hold = await holdSummary(holdId, viewer.userId);
  if (!hold) notFound();
  if (hold.splitId) redirect(`/split/${hold.splitId}`);
  if (hold.orderId) redirect("/tickets");

  const tiers = [...new Set(hold.seats.map((s) => s.tier))];
  return (
    <div className="min-h-dvh">
      <FanNav viewer={viewer} />
      <main className="mx-auto grid max-w-[1100px] gap-7 px-6 py-10 lg:grid-cols-[1fr_444px]">
        <section>
          <h1 className="text-[28px] font-bold tracking-[-0.02em]">Checkout</h1>
          <p className="mt-1 text-[15px] text-muted">Pay for everyone now, or split the bill and let friends pay their own seat.</p>
          {hold.live ? (
            <CheckoutForms live={paymentsLive()} holdId={hold.id} expiresAt={hold.expiresAt.toISOString()} total={hold.price.total} seats={hold.seats} />
          ) : (
            <div className="panel mt-6 p-6">
              <p className="text-[16px] font-semibold">Your hold ran out</p>
              <p className="mt-1 text-[14px] text-muted">The seats went back on sale. Pick them again from the seat map.</p>
              <a href={`/events/${hold.event.slug}?group=${hold.seats.length}`} className="btn-grad mt-5 inline-flex h-12 items-center rounded-full px-6 text-[15px] font-semibold">
                Back to the seat map
              </a>
            </div>
          )}
        </section>

        <aside className="panel h-fit p-[27px]">
          <Cover cover={hold.event.cover} className="h-[140px] rounded-[18px]" iconClass="-right-3 -top-3 size-[110px]" />
          <h2 className="mt-5 text-[24px] font-semibold tracking-[-0.015em]">{hold.event.title}</h2>
          <p className="mt-0.5 text-[15px] text-muted">
            {fmtDay(hold.event.startsAt)} · {fmtTime(hold.event.startsAt)} · {hold.event.venue.name}, {hold.event.venue.city}
          </p>
          <dl className="mt-6 space-y-[14px] text-[15px]">
            <div className="flex justify-between">
              <dt className="text-muted">{hold.seats.length} × {tiers.join(" + ")} · Row {[...new Set(hold.seats.map((s) => s.row))].join(", ")}, {hold.seats.map((s) => s.number).join(", ")}</dt>
              <dd className="font-semibold">{fmtMoney(hold.price.subtotal)}</dd>
            </div>
            <div className="flex justify-between"><dt className="text-muted">Booking fee</dt><dd>{fmtMoney(hold.price.fee)}</dd></div>
            {hold.price.discount > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">{hold.price.promoOff ? `Code ${hold.promoCode}` : "Group discount"}</dt>
                <dd data-testid="discount">-{fmtMoney(hold.price.discount)}</dd>
              </div>
            )}
          </dl>
          {hold.live && <PromoField holdId={hold.id} applied={hold.price.promoOff ? hold.promoCode : null} />}
          <div className="mt-[18px] flex items-center justify-between border-t border-line pt-[18px]">
            <span className="text-[17px] font-semibold">Total</span>
            <span className="text-[30px] font-bold tracking-[-0.02em]">{fmtMoney(hold.price.total)}</span>
          </div>
          <p className="mt-3 text-[13px] text-dim">Split payments are face value per seat: no booking fee, no discounts or codes.</p>
        </aside>
      </main>
    </div>
  );
}
