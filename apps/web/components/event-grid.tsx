import Link from "next/link";
import { fmtDay, fmtRs, fmtTime, type EventCard } from "@seatsense/core";
import { Cover } from "./cover";

export function EventGrid({ events, linkQuery }: { events: EventCard[]; linkQuery?: string }) {
  return (
    <div className="grid gap-[22px] sm:grid-cols-2 lg:grid-cols-3">
      {events.map((e) => {
        const href = `/events/${e.slug}${linkQuery ? `?${linkQuery}` : ""}`;
        return (
          <article key={e.id} className="group rounded-[24px] border border-line bg-panel p-3 transition-colors hover:border-line-2">
            <Link href={href} aria-label={e.title}>
              <Cover cover={e.cover} score={e.score} className="h-[188px] rounded-[18px]" />
            </Link>
            <div className="px-3 pb-2 pt-4">
              <h3 className="text-[21px] font-medium leading-tight tracking-[-0.01em]">
                <Link href={href}>{e.title}</Link>
              </h3>
              <p className="mt-1.5 text-[14.5px] text-muted">
                {fmtDay(e.startsAt)} · {fmtTime(e.startsAt)} · {e.venue.replace(", Lahore", "")}
              </p>
              <div className="mt-5 flex items-center justify-between">
                <span className="text-[17px] font-semibold">{e.minPrice === 0 ? "Free" : fmtRs(e.minPrice)}</span>
                <Link href={href} className="rounded-full border border-line-2 px-4 py-2 text-[15px] font-semibold transition-colors hover:border-white/30 hover:bg-white/5">
                  Get seats
                </Link>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
