import { viewerFromToken, type Viewer } from "@seatsense/core";

/**
 * The mobile app's API (SS-24). The app sends the same session token the website keeps in its cookie,
 * as `Authorization: Bearer <token>`. Responses never set cookies, so they can't be used for CSRF.
 */
export function bearer(req: Request): string | undefined {
  const h = req.headers.get("authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() || undefined : undefined;
}

export async function mobileViewer(req: Request): Promise<Viewer | null> {
  return viewerFromToken(bearer(req));
}

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
export const unauthorised = () => json({ error: "Sign in again." }, 401);
