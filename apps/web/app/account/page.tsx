import Link from "next/link";
import { FanNav, Avatar } from "@/components/nav";
import { requireViewer } from "@/lib/session";
import { closeBlocker } from "@seatsense/core";
import { signOutAction } from "../auth-actions";
import { CloseAccount } from "./close-account";

export default async function AccountPage() {
  const viewer = await requireViewer("/account");
  const blocker = await closeBlocker(viewer.userId);
  return (
    <div className="min-h-dvh">
      <FanNav viewer={viewer} />
      <main className="mx-auto max-w-[560px] px-6 py-14">
        <div className="panel flex items-center gap-4 p-6">
          <Avatar name={viewer.name} className="size-14 text-[18px]" />
          <div>
            <p className="text-[20px] font-semibold">{viewer.name}</p>
            <p className="text-[14px] text-muted">{viewer.email}{viewer.phone ? ` · ${viewer.phone}` : ""}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3">
          <Link href="/tickets" className="panel px-6 py-4 text-[15px] font-semibold hover:border-line-2">Your tickets</Link>
          {viewer.organisationIds.length > 0 ? (
            <Link href="/organiser" className="panel px-6 py-4 text-[15px] font-semibold hover:border-line-2">Organiser dashboard</Link>
          ) : (
            <Link href="/organiser/start" className="panel px-6 py-4 text-[15px] font-semibold hover:border-line-2">Sell tickets on SeatSense</Link>
          )}
          <form action={signOutAction}>
            <button className="panel w-full px-6 py-4 text-left text-[15px] font-semibold text-muted hover:text-white">Sign out</button>
          </form>
        </div>
        <section className="panel mt-8 space-y-4 p-6" aria-labelledby="your-data">
          <h2 id="your-data" className="text-[17px] font-semibold">Your data</h2>
          <p className="text-[14px] text-muted">
            See what we keep and why in the <Link href="/privacy" className="text-white underline-offset-2 hover:underline">privacy policy</Link>.
          </p>
          <a href="/account/data" download className="inline-flex h-11 items-center rounded-full border border-line-2 bg-panel-2 px-5 text-[15px] font-semibold hover:border-white/25" data-testid="download-data">
            Download my data
          </a>
          <div className="border-t border-line pt-4">
            <CloseAccount blocker={blocker} />
          </div>
        </section>
      </main>
    </div>
  );
}
