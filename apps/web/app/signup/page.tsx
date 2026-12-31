import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { safeNext } from "@/lib/session";
import { signUpAction } from "../auth-actions";

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  return (
    <AuthShell title="Create your account" sub="Your tickets live here, and friends can split the bill with you.">
      <AuthForm
        action={signUpAction}
        next={next}
        submit="Create account"
        fields={[
          { name: "name", label: "Name", autoComplete: "name" },
          { name: "email", label: "Email", type: "email", autoComplete: "email" },
          { name: "phone", label: "Mobile number (for tickets and reminders)", type: "tel", autoComplete: "tel", placeholder: "(212) 555-0100", required: false },
          { name: "password", label: "Password (10+ characters)", type: "password", autoComplete: "new-password" },
        ]}
        alt={{ text: "Already have an account?", href: "/signin", label: "Sign in" }}
        legal
      />
    </AuthShell>
  );
}
