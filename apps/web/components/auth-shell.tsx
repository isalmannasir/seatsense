import type { ReactNode } from "react";
import { Logo } from "./nav";

export function AuthShell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="glow-top grid min-h-dvh place-items-center px-6 py-16">
      <div className="w-full max-w-[420px]">
        <Logo />
        <h1 className="mt-10 text-[34px] font-bold tracking-[-0.03em]">{title}</h1>
        <p className="mt-1 text-[15px] text-muted">{sub}</p>
        {children}
      </div>
    </div>
  );
}
