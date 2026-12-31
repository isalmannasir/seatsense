import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Megaphone, Banknote, Sparkles, Tag, Ticket, Users } from "lucide-react";
import { fmtDay, refundsDue, salesDashboard, waitlistCount } from "@seatsense/core";
import { OrganiserNav } from "@/components/nav";
import { BLOCK_COLORS, requireOrganiser } from "@/lib/organiser";
import { RefundsPanel } from "./refunds";
import { SalesActions } from "./sales-actions";

export const dynamic = "force-dynamic";

/** Compact money for tiles and axes: "$1.2M", "$18K", "$950" (amounts are cents). */
function fmtCompact(cents: number) {
  const n = cents / 100;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export default async function SalesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireOrganiser(`/organiser/events/${id}/sales`);
  const d = await salesDashboard(id, viewer.organisationIds);
  if (!d) notFound();
  const [due, waiting] = await Promise.all([refundsDue(id, viewer.adminOrgIds), waitlistCount(id)]);

  const stats = [
    { label: "Tickets sold", value: `${d.sold.toLocaleString("en-US")} / ${d.capacity.toLocaleString("en-US")}`, icon: Ticket },
    { label: "Revenue", value: fmtCompact(d.revenue), icon: Banknote },
    { label: "Group bookings", value: `${Math.round(d.groupShare * 100)}%`, icon: Users },
    { label: "Days to show", value: String(d.daysToShow), icon: CalendarDays },
  ];

  // Area chart in a 1000 x 220 box.
  const max = Math.max(1, ...d.cumulative);
  const n = d.cumulative.length;
  const pts = d.cumulative.map((v, i) => [n === 1 ? 1000 : (i / (n - 1)) * 1000, 220 - (v / max) * 200] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1]!;

  return (
    <div className="min-h-dvh">
      <OrganiserNav active="sales" viewer={viewer} eventId={id} />
      <main className="mx-auto max-w-[1600px] px-6 pb-16 pt-[34px] lg:px-[62px]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[14.5px] text-muted">
              {fmtDay(d.event.startsAt)} · {d.event.venue}
            </p>
            <h1 className="mt-1 text-[44px] font-bold leading-tight tracking-[-0.035em]">{d.event.title}</h1>
          </div>
          <div className="flex gap-3 pb-1">
            <Link href={`/organiser/events/${id}/seating`} className="flex h-11 items-center gap-2 rounded-full border border-line-2 bg-panel-2 px-4 text-[15px] font-semibold hover:border-white/25">
              <Tag className="size-[18px]" strokeWidth={1.75} /> Price rules
            </Link>
            <SalesActions kind="promote" />
          </div>
        </div>

        {d.event.status === "CANCELLED" && (
          <div role="status" className="mt-5 rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-4 text-[15px]" data-testid="cancelled-banner">
            Cancelled{d.event.cancelReason ? `: ${d.event.cancelReason}` : "."} Sales are stopped and paid orders are marked for refund.
          </div>
        )}
        {waiting > 0 && d.event.status !== "CANCELLED" && (
          <p className="mt-5 rounded-2xl border border-line bg-panel px-5 py-3 text-[15px]" data-testid="waitlist-count">
            {waiting} fan{waiting === 1 ? " is" : "s are"} on the waitlist. They&rsquo;re emailed when seats come back.
          </p>
        )}
        {viewer.adminOrgIds.length > 0 && (d.event.status === "CANCELLED" || due.length > 0) && <RefundsPanel eventId={id} due={due} />}

        <div className="mt-6 grid gap-[19px] sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-[24px] border border-line bg-panel px-5 py-6">
              <div className="flex items-start justify-between">
                <p className="text-[12.5px] font-semibold uppercase tracking-[0.14em] text-muted">{s.label}</p>
                <s.icon className="size-[18px] text-muted" strokeWidth={1.5} />
              </div>
              <p className="mt-3 text-[34px] font-bold tracking-[-0.03em]" data-testid={`stat-${s.label}`}>{s.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-[22px] grid gap-[19px] lg:grid-cols-[minmax(0,1fr)_444px]">
          <section className="rounded-[24px] border border-line bg-panel px-5 pb-6 pt-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold">Sales since launch</h2>
              <span className="text-[12.5px] text-muted">cumulative tickets</span>
            </div>
            <div className="relative mt-5 h-[220px]">
              <svg viewBox="0 0 1000 220" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-label="Cumulative tickets sold per day">
                <defs>
                  <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#db2777" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#db2777" stopOpacity="0.08" />
                  </linearGradient>
                </defs>
                {[55, 113, 171].map((y) => (
                  <line key={y} x1="0" x2="1000" y1={y} y2={y} stroke="#2a2433" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
                ))}
                <path d={`${line} L1000,220 L0,220 Z`} fill="url(#fill)" />
                <path d={line} fill="none" stroke="#db2777" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              </svg>
              <span className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand bg-panel" style={{ left: `${last[0] / 10}%`, top: `${(last[1] / 220) * 100}%` }} />
            </div>
          </section>

          <section className="h-fit rounded-[24px] border border-line bg-panel px-5 pb-6 pt-5">
            <h2 className="text-[18px] font-semibold">Sold by block</h2>
            <ul className="mt-3 space-y-[22px]">
              {d.byTier.map((t, i) => (
                <li key={t.id}>
                  <div className="flex items-center justify-between text-[15px]">
                    <span className="flex items-center gap-2.5">
                      <span className="size-3 rounded-[3px]" style={{ background: BLOCK_COLORS[i % BLOCK_COLORS.length] }} /> {t.name}
                    </span>
                    <span>
                      <b className="font-semibold">{t.sold.toLocaleString("en-US")}</b> <span className="text-muted">/ {t.total.toLocaleString("en-US")}</span>
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full" style={{ width: `${t.rate * 100}%`, background: BLOCK_COLORS[i % BLOCK_COLORS.length] }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="mt-[22px] grid gap-[19px] lg:grid-cols-2">
          <section className="rounded-[24px] border border-line bg-panel px-5 pb-3 pt-5">
            <h2 className="text-[18px] font-semibold">What fans ask the AI for</h2>
            {d.topSearches.length === 0 ? (
              <p className="py-6 text-[14.5px] text-muted">No searches have led to this event yet.</p>
            ) : (
              <ul className="mt-2">
                {d.topSearches.map((s) => (
                  <li key={s.query} className="flex items-center justify-between border-b border-line py-[11px] text-[15px] last:border-0">
                    <span className="text-white/90">&ldquo;{s.query}&rdquo;</span>
                    <span className="font-semibold">{s.count.toLocaleString("en-US")}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {d.suggestion && (
            <section className="h-fit rounded-[24px] border border-[#5b1636] px-5 py-5" style={{ background: "linear-gradient(110deg, #3a0e27 0%, #2a0f2e 55%, #1d1236 100%)" }}>
              <p className="flex items-center gap-2 text-[15px] font-semibold text-[#f472b6]">
                <Sparkles className="size-[18px]" strokeWidth={1.75} /> Suggestion
              </p>
              <p className="mt-3 text-[16px] leading-relaxed text-white/90">{d.suggestion.text}</p>
              <SalesActions kind="bundle" />
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
