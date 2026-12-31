import Link from "next/link";
import type { ReactNode } from "react";

export const LEGAL = {
  company: "Nexl Solutions LLC",
  email: "info@nexlsolutions.com",
  updated: "31 December 2026",
  // Set LEGAL_ADDRESS once the company's postal address is confirmed.
  address: () => process.env["LEGAL_ADDRESS"] || "available on request by email",
};

/** Shared layout for the privacy policy and terms. Draft wording: needs a US lawyer's review before launch. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-[760px] px-6 py-14">
      <Link href="/" className="text-[14px] text-muted hover:text-white">SeatSense</Link>
      <h1 className="mt-3 text-[40px] font-bold tracking-[-0.03em]">{title}</h1>
      <p className="mt-1 text-[14px] text-muted">Last updated {LEGAL.updated}</p>
      <div className="legal mt-8 space-y-4 text-[15.5px] leading-relaxed text-white/85 [&_h2]:mt-9 [&_h2]:text-[20px] [&_h2]:font-semibold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc [&_a]:text-brand">
        {children}
      </div>
      <p className="mt-12 border-t border-line pt-6 text-[14px] text-muted">
        {LEGAL.company} · Postal address {LEGAL.address()} · <a href={`mailto:${LEGAL.email}`} className="hover:text-white">{LEGAL.email}</a>
        <span className="mx-2">·</span>
        <Link href="/privacy" className="hover:text-white">Privacy</Link>
        <span className="mx-2">·</span>
        <Link href="/terms" className="hover:text-white">Terms</Link>
      </p>
    </main>
  );
}
