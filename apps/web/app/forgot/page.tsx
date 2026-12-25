import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { forgotAction } from "../auth-actions";

export default async function ForgotPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  if ((await searchParams).sent) {
    return (
      <AuthShell title="Check your email" sub="If that address has a SeatSense account, a link to choose a new password is on its way. It works for one hour.">
        <p className="mt-8 text-center text-[14px] text-muted">
          <Link href="/signin" className="font-semibold text-white hover:text-brand">Back to sign in</Link>
        </p>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Forgot your password?" sub="Enter your email and we'll send you a link to choose a new one.">
      <AuthForm
        action={forgotAction}
        next="/tickets"
        submit="Send link"
        fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }]}
        alt={{ text: "Remembered it?", href: "/signin", label: "Sign in" }}
      />
    </AuthShell>
  );
}
