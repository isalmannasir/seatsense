import { readFile } from "node:fs/promises";
import path from "node:path";
import { appleWalletOn, buildApplePass, walletTicket } from "@seatsense/core";
import { baseUrl } from "@/lib/base-url";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const IMAGES = ["icon.png", "icon@2x.png", "icon@3x.png", "logo.png", "logo@2x.png"];

/** Downloads the Apple Wallet pass (.pkpass) for one ticket (SS-23). */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (!appleWalletOn()) return new Response("Apple Wallet isn't connected yet", { status: 404 });
  const { code } = await params;
  const t = await walletTicket(code);
  if (!t) return new Response("Ticket not found", { status: 404 });
  const dir = path.join(process.cwd(), "wallet");
  const images = Object.fromEntries(await Promise.all(IMAGES.map(async (n) => [n, await readFile(path.join(dir, n))] as const)));
  const pass = buildApplePass(t, await baseUrl(), images);
  return new Response(new Uint8Array(pass), {
    headers: { "content-type": "application/vnd.apple.pkpass", "content-disposition": `attachment; filename="seatsense-${t.code}.pkpass"`, "cache-control": "no-store" },
  });
}
