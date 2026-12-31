import Link from "next/link";
import { MapPin, Ticket } from "lucide-react";
import { initials, type Viewer } from "@seatsense/core";

export const FAN_TABS = [
  { href: "/discover", label: "Discover", key: "discover" },
  { href: "/browse/concerts", label: "Concerts", key: "concerts" },
  { href: "/browse/sports", label: "Sports", key: "sports" },
  { href: "/browse/comedy", label: "Comedy", key: "comedy" },
  { href: "/browse/experiences", label: "Experiences", key: "experiences" },
] as const;

export function Logo() {
  return (
    <Link href="/" aria-label="SeatSense home" className="flex shrink-0 items-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-on-dark.svg" alt="SeatSense" width={140} height={34} className="h-[34px] w-auto" />
    </Link>
  );
}

export function Avatar({ name, className = "" }: { name: string; className?: string }) {
  return (
    <span className={`grid size-10 place-items-center rounded-full bg-[#9333ea] text-[14px] font-semibold ${className}`}>{initials(name)}</span>
  );
}

function Tab({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link href={href} className={`relative flex h-full items-center text-[15px] transition-colors ${active ? "text-white" : "text-muted hover:text-white"}`}>
      {label}
      {active && <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-gradient-to-r from-brand to-brand/70" />}
    </Link>
  );
}

export function FanNav({ active, viewer }: { active?: string; viewer: Viewer | null }) {
  return (
    <header className="border-b border-line/80">
      <div className="mx-auto flex h-[72px] max-w-[1600px] items-center gap-14 px-6 lg:px-10">
        <Logo />
        <nav className="hidden h-full items-center gap-8 md:flex">
          {FAN_TABS.map((t) => (
            <Tab key={t.key} href={t.href} label={t.label} active={active === t.key} />
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4">
          <span className="hidden items-center gap-1.5 text-[15px] text-muted sm:flex">
            <MapPin className="size-[18px]" strokeWidth={1.75} /> {process.env["APP_CITY"] || "New York"}
          </span>
          <Link href="/tickets" className="flex h-11 items-center gap-2 rounded-full border border-line-2 bg-panel-2 px-4 text-[15px] font-semibold hover:border-white/20">
            <Ticket className="size-[18px]" strokeWidth={1.75} /> My tickets
          </Link>
          {viewer ? (
            <Link href="/account" aria-label="Account">
              <Avatar name={viewer.name} />
            </Link>
          ) : (
            <Link href="/signin" className="text-[15px] font-semibold text-muted hover:text-white">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export function OrganiserNav({ active, viewer, eventId }: { active: string; viewer: Viewer; eventId?: string }) {
  const q = eventId ? `/organiser/events/${eventId}` : "/organiser";
  const tabs = [
    { key: "events", label: "Events", href: "/organiser" },
    { key: "sales", label: "Sales", href: `${q}/sales` },
    { key: "seating", label: "Seating", href: `${q}/seating` },
    ...(eventId ? [{ key: "check-in", label: "Check-in", href: `${q}/check-in` }] : []),
    ...(eventId && viewer.adminOrgIds.length ? [{ key: "promos", label: "Promo codes", href: `${q}/promos` }, { key: "edit", label: "Edit", href: `${q}/edit` }] : []),
    { key: "payouts", label: "Payouts", href: "/organiser/payouts" },
    { key: "team", label: "Team", href: "/organiser/team" },
  ];
  return (
    <header className="border-b border-line/80">
      <div className="mx-auto flex h-[72px] max-w-[1600px] items-center px-6 lg:px-10">
        <Logo />
        <span className="ml-12 rounded-full bg-chip px-3 py-1 text-[13px] font-semibold">Organiser</span>
        <nav className="ml-14 hidden h-full items-center gap-8 md:flex">
          {tabs.map((t) => (
            <Tab key={t.key} href={t.href} label={t.label} active={active === t.key} />
          ))}
        </nav>
        <Link href="/account" aria-label="Account" className="ml-auto">
          <Avatar name={viewer.name} className="bg-[#16a34a]" />
        </Link>
      </div>
    </header>
  );
}
