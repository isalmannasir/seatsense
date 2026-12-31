import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { listEvents } from "@seatsense/core";
import { currentViewer } from "@/lib/session";
import { Landing } from "./landing/landing";

const title = "SeatSense: describe the night, get the seats";
const description = "Tell SeatSense what you're in the mood for, who's coming and your budget. It finds the event, picks seats that sit together, and lets friends pay their own share.";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: "SeatSense", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  // Old links to /?q= and signed-in fans go straight to search.
  if (q !== undefined) redirect(`/discover?q=${encodeURIComponent(q)}`);
  if (await currentViewer()) redirect("/discover");
  const events = (await listEvents()).slice(0, 3);
  return <Landing events={events} city={process.env["APP_CITY"] || "New York"} />;
}
