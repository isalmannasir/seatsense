import { googleWalletOn, googleWalletUrl, walletTicket } from "@seatsense/core";
import { baseUrl } from "@/lib/base-url";

export const dynamic = "force-dynamic";

/** Sends the fan to Google's "Save to Google Wallet" page for one ticket (SS-23). */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (!googleWalletOn()) return new Response("Google Wallet isn't connected yet", { status: 404 });
  const { code } = await params;
  const t = await walletTicket(code);
  if (!t) return new Response("Ticket not found", { status: 404 });
  return Response.redirect(googleWalletUrl(t, await baseUrl()), 303);
}
