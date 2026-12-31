import { notFound } from "next/navigation";
import { fmtDay, pendingOrganisers, platformAdmin } from "@seatsense/core";
import { FanNav } from "@/components/nav";
import { requireViewer } from "@/lib/session";
import { approveAction } from "./actions";

export const dynamic = "force-dynamic";

/** SeatSense staff only (PLATFORM_ADMIN_EMAILS): new organisers waiting for approval. */
export default async function AdminOrganisersPage() {
  const viewer = await requireViewer("/admin/organisers");
  if (!platformAdmin(viewer.email)) notFound();
  const orgs = await pendingOrganisers();
  return (
    <div className="min-h-dvh">
      <FanNav viewer={viewer} />
      <main className="mx-auto max-w-[900px] px-6 py-12">
        <h1 className="text-[36px] font-bold tracking-[-0.03em]">Organisers to approve</h1>
        <p className="mt-1 text-[15px] text-muted">Check each one is real (website, socials, a quick call) before approving. Approving puts their events on sale.</p>
        {orgs.length === 0 && <p className="panel mt-6 p-6 text-[15px] text-muted">Nobody is waiting.</p>}
        <ul className="mt-6 space-y-4">
          {orgs.map((o) => (
            <li key={o.id} className="panel p-6" data-testid="pending-organiser">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[18px] font-semibold">{o.name}</p>
                  <p className="text-[14px] text-muted">
                    Signed up {fmtDay(o.createdAt)} · {o._count.events} event{o._count.events === 1 ? "" : "s"} drafted
                  </p>
                  {o.memberships.map((m) => (
                    <p key={m.id} className="text-[14px]">{m.user.name} · {m.user.email}{m.user.phone ? ` · ${m.user.phone}` : ""}</p>
                  ))}
                  {o.website && <a href={o.website} target="_blank" rel="noreferrer noopener" className="text-[14px] text-brand">{o.website}</a>}
                  {o.about && <p className="mt-2 whitespace-pre-line text-[14.5px] text-muted">{o.about}</p>}
                </div>
                <form action={approveAction.bind(null, o.id)}>
                  <button className="btn-grad h-11 rounded-full px-5 text-[15px] font-semibold" data-testid="approve">Approve</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
