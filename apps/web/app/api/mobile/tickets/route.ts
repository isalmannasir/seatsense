import { appleWalletOn, fmtClock, fmtDay, googleWalletOn, myTickets, qrPayload } from "@seatsense/core";
import { baseUrl } from "@/lib/base-url";
import { json, mobileViewer, unauthorised } from "@/lib/mobile-api";

export const dynamic = "force-dynamic";

/** The signed-in fan's upcoming tickets, each with the QR text the gate scans. */
export async function GET(req: Request) {
  const viewer = await mobileViewer(req);
  if (!viewer) return unauthorised();
  const [orders, base] = await Promise.all([myTickets(viewer.userId), baseUrl()]);
  const apple = appleWalletOn(), google = googleWalletOn();
  return json({
    tickets: orders
      .filter((o) => o.status === "PAID")
      .map((o) => ({
        orderId: o.orderId,
        title: o.event.title,
        venue: `${o.event.venue.name}, ${o.event.venue.city}`,
        date: fmtDay(o.event.startsAt),
        doors: fmtClock(o.event.doorsAt),
        gate: o.event.gate,
        block: o.tier,
        row: o.row,
        seats: o.seats,
        codes: o.tickets.map((t) => ({
          code: t.code,
          seat: t.seat,
          qr: qrPayload(t.code),
          appleWallet: apple ? `${base}/api/wallet/apple/${t.code}` : null,
          googleWallet: google ? `${base}/api/wallet/google/${t.code}` : null,
        })),
      })),
    manageUrl: `${base}/tickets`,
  });
}
