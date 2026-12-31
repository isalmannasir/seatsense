import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { organisationsFor } from "@seatsense/core";
import { FanNav } from "@/components/nav";
import { requireViewer } from "@/lib/session";
import { StartForm } from "./start-form";

export const metadata: Metadata = { title: "Sell tickets on SeatSense" };
export const dynamic = "force-dynamic";

export default async function StartOrganiserPage() {
  const viewer = await requireViewer("/organiser/start");
  if ((await organisationsFor(viewer.userId)).length) redirect("/organiser");
  return (
    <div className="min-h-dvh">
      <FanNav viewer={viewer} />
      <main className="mx-auto max-w-[560px] px-6 py-14">
        <h1 className="text-[36px] font-bold tracking-[-0.03em]">Sell tickets on SeatSense</h1>
        <p className="mt-2 text-[15.5px] text-muted">
          Set up your venues and events straight away. Because SeatSense takes the card payments, we check every new organiser before their tickets go on sale, and email you when you&rsquo;re approved.
        </p>
        <div className="mt-6">
          <StartForm />
        </div>
      </main>
    </div>
  );
}
