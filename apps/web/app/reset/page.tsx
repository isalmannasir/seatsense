import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { resetAction } from "../auth-actions";

export const metadata = { referrer: "no-referrer" as const }; // the link holds a secret

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <AuthShell title="Choose a new password" sub="You'll be signed out on your other devices.">
      <AuthForm
        action={resetAction.bind(null, token)}
        next="/tickets"
        submit="Save password"
        fields={[{ name: "password", label: "New password (10+ characters)", type: "password", autoComplete: "new-password" }]}
        alt={{ text: "Link expired?", href: "/forgot", label: "Send a new one" }}
      />
    </AuthShell>
  );
}
