import { exportMyData } from "@seatsense/core";
import { currentViewer } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Download everything SeatSense holds about the signed-in person, as JSON. */
export async function GET() {
  const viewer = await currentViewer();
  if (!viewer) return new Response("Sign in first", { status: 401 });
  const data = await exportMyData(viewer.userId);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="seatsense-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
