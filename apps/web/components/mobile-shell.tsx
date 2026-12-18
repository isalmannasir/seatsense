import type { ReactNode } from "react";
import Link from "next/link";
import { Compass, Sparkles, Ticket, User } from "lucide-react";
import type { Viewer } from "@seatsense/core";
import { FanNav } from "./nav";

const TABS = [
  { key: "discover", href: "/", label: "Discover", icon: Compass },
  { key: "search", href: "/#search", label: "Search", icon: Sparkles },
  { key: "tickets", href: "/tickets", label: "Tickets", icon: Ticket },
  { key: "profile", href: "/account", label: "Profile", icon: User },
];

/** Phone-first screens (tickets, split): the app layout on phones, a centred column under the web nav on desktop. */
export function MobileShell({ viewer, tab, children }: { viewer: Viewer | null; tab?: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh pb-[92px] md:pb-0">
      <div className="hidden md:block">
        <FanNav viewer={viewer} />
      </div>
      <main className="mx-auto w-full max-w-[420px] px-[22px] pt-6 md:pb-16 md:pt-10">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-line bg-[#0c0a11]/95 pb-[max(env(safe-area-inset-bottom),14px)] pt-3 backdrop-blur md:hidden">
        {TABS.map((t) => (
          <Link key={t.key} href={t.href} className={`flex flex-col items-center gap-1 text-[11.5px] ${tab === t.key ? "text-[#f472b6]" : "text-muted"}`}>
            <t.icon className="size-6" strokeWidth={1.5} />
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
