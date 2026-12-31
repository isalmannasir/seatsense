import { headers } from "next/headers";

/** The caller's IP for rate limits. Vercel sets x-forwarded-for; the first entry is the client. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}
