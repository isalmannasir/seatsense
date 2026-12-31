import { teamFor } from "@seatsense/core";
import { OrganiserNav } from "@/components/nav";
import { requireOrganiser } from "@/lib/organiser";
import { InviteForm, RowAction } from "./team-forms";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const viewer = await requireOrganiser("/organiser/team");
  const admin = viewer.adminOrgIds.length > 0;
  const team = await teamFor(admin ? viewer.adminOrgIds[0]! : viewer.organisationIds[0]!);
  return (
    <div className="min-h-dvh">
      <OrganiserNav active="team" viewer={viewer} />
      <main className="mx-auto max-w-[900px] px-6 py-10">
        <h1 className="text-[44px] font-bold tracking-[-0.035em]">Team</h1>
        <p className="mt-1 text-[15px] text-muted">Admins manage events, refunds and the team. Staff see events and sales and check tickets at the door.</p>
        <ul className="panel mt-6 divide-y divide-line">
          {team.members.map((m) => (
            <li key={m.userId} className="flex items-center justify-between gap-3 px-6 py-4" data-testid="member">
              <div className="min-w-0">
                <p className="truncate text-[15.5px] font-medium">{m.name}{m.userId === viewer.userId && <span className="ml-2 text-[13px] text-muted">You</span>}</p>
                <p className="text-[13.5px] text-muted">{m.email} · {m.role === "ADMIN" ? "Admin" : "Staff"}</p>
              </div>
              {admin && <RowAction kind="remove" id={m.userId} label={m.userId === viewer.userId ? "Leave" : "Remove"} />}
            </li>
          ))}
          {team.invites.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 px-6 py-4" data-testid="pending-invite">
              <div>
                <p className="text-[15.5px]">{i.email}</p>
                <p className="text-[13.5px] text-muted">Invited as {i.role === "ADMIN" ? "admin" : "staff"} · not accepted yet</p>
              </div>
              {admin && <RowAction kind="revoke" id={i.id} label="Cancel invite" />}
            </li>
          ))}
        </ul>
        {admin && <div className="mt-6"><InviteForm /></div>}
      </main>
    </div>
  );
}
