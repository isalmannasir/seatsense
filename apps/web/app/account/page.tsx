import Link from "next/link";
import { FanNav, Avatar } from "@/components/nav";
import { requireViewer } from "@/lib/session";
import { signOutAction } from "../auth-actions";

export default async function AccountPage() {
  const viewer = await requireViewer("/account");
  return (
    <div className="min-h-dvh">
      <FanNav viewer={viewer} />
      <main className="mx-auto max-w-[560px] px-6 py-14">
        <div className="panel flex items-center gap-4 p-6">
          <Avatar name={viewer.name} className="size-14 text-[18px]" />
          <div>
            <p className="text-[20px] font-semibold">{viewer.name}</p>
            <p className="text-[14px] text-muted">{viewer.email}{viewer.phone ? ` · ${viewer.phone}` : ""}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3">
          <Link href="/tickets" className="panel px-6 py-4 text-[15px] font-semibold hover:border-line-2">Your tickets</Link>
          {viewer.organisationIds.length > 0 && (
            <Link href="/organiser" className="panel px-6 py-4 text-[15px] font-semibold hover:border-line-2">Organiser dashboard</Link>
          )}
          <form action={signOutAction}>
            <button className="panel w-full px-6 py-4 text-left text-[15px] font-semibold text-muted hover:text-white">Sign out</button>
          </form>
        </div>
      </main>
    </div>
  );
}
