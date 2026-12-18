import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { viewerFromToken, type Viewer } from "@seatsense/core";

export const SESSION_COOKIE = "ss_session";

export async function currentViewer(): Promise<Viewer | null> {
  const jar = await cookies();
  return viewerFromToken(jar.get(SESSION_COOKIE)?.value);
}

export async function requireViewer(next = "/"): Promise<Viewer> {
  const viewer = await currentViewer();
  if (!viewer) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return viewer;
}

export async function setSessionCookie(token: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env["NODE_ENV"] === "production",
    path: "/",
    maxAge: 30 * 86400,
  });
}

export { safeNext } from "./safe-next";
