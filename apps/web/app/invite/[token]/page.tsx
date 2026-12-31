import Link from "next/link";
import { inviteByToken } from "@seatsense/core";
import { AuthShell } from "@/components/auth-shell";
import { currentViewer } from "@/lib/session";
import { AcceptButton } from "./accept-button";

export const dynamic = "force-dynamic";

/** The link from a team invite email. The token is the credential; the account must use the invited email. */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, viewer] = await Promise.all([inviteByToken(token), currentViewer()]);
  if (!invite) {
    return (
      <AuthShell title="This invite has run out" sub="It may have been used already or be more than 7 days old. Ask the person who invited you for a new one.">
        <Link href="/" className="text-[15px] font-semibold text-brand">Go to SeatSense</Link>
      </AuthShell>
    );
  }
  const here = `/invite/${token}`;
  const role = invite.role === "ADMIN" ? "an admin" : "staff";
  return (
    <AuthShell title={`Join ${invite.organisation.name}`} sub={`You're invited as ${role}. The invite is for ${invite.email}.`}>
      {viewer ? (
        viewer.email === invite.email ? (
          <AcceptButton token={token} />
        ) : (
          <p className="text-[15px] text-muted">You&rsquo;re signed in as {viewer.email}. Sign out, then sign in or create an account with {invite.email} to accept.</p>
        )
      ) : (
        <div className="flex flex-col gap-3">
          <Link href={`/signup?next=${encodeURIComponent(here)}`} className="btn-grad flex h-[52px] items-center justify-center rounded-full text-[16px] font-semibold">Create an account</Link>
          <Link href={`/signin?next=${encodeURIComponent(here)}`} className="text-center text-[15px] font-semibold text-white hover:text-brand">I already have an account</Link>
        </div>
      )}
    </AuthShell>
  );
}
