import { OrganiserNav } from "@/components/nav";
import { requireOrganiser } from "@/lib/organiser";

export default async function PayoutsPage() {
  const viewer = await requireOrganiser("/organiser/payouts");
  return (
    <div className="min-h-dvh">
      <OrganiserNav active="payouts" viewer={viewer} />
      <main className="mx-auto max-w-[900px] px-6 py-14">
        <h1 className="text-[36px] font-bold tracking-[-0.03em]">Payouts</h1>
        <div className="panel mt-6 p-6">
          <p className="text-[16px] font-semibold">Payments are in test mode</p>
          <p className="mt-1 text-[14.5px] text-muted">Payouts start once a live payment account (Stripe or a local gateway) is connected. Until then, orders are recorded but no money moves.</p>
        </div>
      </main>
    </div>
  );
}
