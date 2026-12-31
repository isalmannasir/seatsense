import { redirect } from "next/navigation";
import { requireViewer } from "./session";

export async function requireOrganiser(next: string) {
  const viewer = await requireViewer(next);
  if (viewer.organisationIds.length === 0) redirect("/organiser/start");
  return viewer;
}

/** Admin-only pages and actions (team, new events, editing, cancelling, refunds). Staff go back to the dashboard. */
export async function requireAdmin(next: string) {
  const viewer = await requireOrganiser(next);
  if (viewer.adminOrgIds.length === 0) redirect("/organiser");
  return viewer;
}

export const BLOCK_COLORS = ["#ec4899", "#db2777", "#8b5cf6", "#6b6382", "#0ea5e9", "#f59e0b"];
