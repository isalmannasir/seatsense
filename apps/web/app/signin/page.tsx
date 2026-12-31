import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { safeNext } from "@/lib/session";
import { signInAction } from "../auth-actions";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; closed?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  return (
    <AuthShell title="Welcome back" sub={sp.closed ? "Your account is closed. Thanks for using SeatSense." : "Sign in to hold seats and see your tickets."}>
      <AuthForm
        action={signInAction}
        next={next}
        submit="Sign in"
        fields={[
          { name: "email", label: "Email", type: "email", autoComplete: "email" },
          { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
        ]}
        alt={{ text: "New to SeatSense?", href: "/signup", label: "Create an account" }}
        helper={{ href: "/forgot", label: "Forgot password?" }}
      />
    </AuthShell>
  );
}
