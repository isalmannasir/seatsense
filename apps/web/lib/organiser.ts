import { redirect } from "next/navigation";
import { requireViewer } from "./session";

export async function requireOrganiser(next: string) {
  const viewer = await requireViewer(next);
  if (viewer.organisationIds.length === 0) redirect("/organiser/start");
  return viewer;
}

export const BLOCK_COLORS = ["#ec4899", "#db2777", "#8b5cf6", "#6b6382", "#0ea5e9", "#f59e0b"];
