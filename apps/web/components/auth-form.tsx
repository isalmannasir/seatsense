"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { AuthState } from "@/app/auth-actions";

type Field = { name: string; label: string; type?: string; autoComplete?: string; placeholder?: string; required?: boolean };

export function AuthForm({
  action, fields, submit, next, alt, helper, legal,
}: {
  action: (s: AuthState, f: FormData) => Promise<AuthState>;
  fields: Field[];
  submit: string;
  next: string;
  alt: { text: string; href: string; label: string };
  /** Shows the terms and privacy line above the button (sign-up). */
  legal?: boolean;
  helper?: { href: string; label: string };
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="mt-8 space-y-4">
      <input type="hidden" name="next" value={next} />
      {fields.map((f) => (
        <label key={f.name} className="block">
          <span className="text-[14px] text-muted">{f.label}</span>
          <input
            name={f.name}
            type={f.type ?? "text"}
            autoComplete={f.autoComplete}
            placeholder={f.placeholder}
            required={f.required ?? true}
            className="mt-1.5 h-12 w-full rounded-2xl border border-line-2 bg-panel-2 px-4 text-[16px] outline-none placeholder:text-dim focus:border-brand/60"
          />
        </label>
      ))}
      {helper && (
        <p className="-mt-1 text-right text-[14px]">
          <Link href={helper.href} className="font-semibold text-muted hover:text-white">{helper.label}</Link>
        </p>
      )}
      {state.error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[14px] text-red-300">{state.error}</p>}
      {legal && (
        <p className="text-[13px] text-muted">
          By creating an account you agree to the <Link href="/terms" className="text-white hover:text-brand">Terms</Link> and{" "}
          <Link href="/privacy" className="text-white hover:text-brand">Privacy policy</Link>.
        </p>
      )}
      <button disabled={pending} className="btn-grad h-[52px] w-full rounded-full text-[16px] font-semibold disabled:opacity-60">
        {pending ? "One moment…" : submit}
      </button>
      <p className="text-center text-[14px] text-muted">
        {alt.text}{" "}
        <Link href={`${alt.href}?next=${encodeURIComponent(next)}`} className="font-semibold text-white hover:text-brand">
          {alt.label}
        </Link>
      </p>
    </form>
  );
}
