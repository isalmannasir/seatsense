import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { confirmShareReturn, sendReceipt } from "@seatsense/core";
import { currentViewer } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Stripe sends people here after paying a share. Confirms with Stripe, then shows the split or share page. */
export default async function ShareDonePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [r, viewer] = await Promise.all([confirmShareReturn(token), currentViewer()]);
  if (!r) notFound();
  if (r.result === "complete") after(() => sendReceipt(r.share.split.orderId));
  const ownerHere = r.share.isOwner && viewer?.userId != null;
  redirect(ownerHere ? `/split/${r.share.splitId}` : `/pay/${token}`);
}
