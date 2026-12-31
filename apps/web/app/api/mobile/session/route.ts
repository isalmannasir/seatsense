import { allow, LIMITS, signIn, signOut } from "@seatsense/core";
import { clientIp } from "@/lib/client-ip";
import { bearer, json, mobileViewer, unauthorised } from "@/lib/mobile-api";

export const dynamic = "force-dynamic";

/** Signs in from the app: `{ email, password }` gives back a session token. Same limits as the website. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) return json({ error: "Enter your email and password." }, 400);
  if (!(await allow(`signin:ip:${await clientIp()}`, ...LIMITS.signInPerIp)) || !(await allow(`signin:email:${email}`, ...LIMITS.signInPerEmail)))
    return json({ error: "Too many tries. Wait a few minutes and try again." }, 429);
  const token = await signIn(email, password);
  if (!token) return json({ error: "That email and password don't match." }, 401);
  const viewer = (await mobileViewer(new Request(req.url, { headers: { authorization: `Bearer ${token}` } })))!;
  return json({ token, name: viewer.name, email: viewer.email });
}

/** Who is signed in. */
export async function GET(req: Request) {
  const viewer = await mobileViewer(req);
  return viewer ? json({ name: viewer.name, email: viewer.email }) : unauthorised();
}

/** Signs out: the token stops working everywhere. */
export async function DELETE(req: Request) {
  const token = bearer(req);
  if (token) await signOut(token);
  return new Response(null, { status: 204 });
}
