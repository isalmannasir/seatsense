import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, CalendarPlus, ChartColumn, MessageSquare, QrCode, ScanLine, Search, Send, Sparkles, Ticket, Users } from "lucide-react";
import type { EventCard } from "@seatsense/core";
import { EventGrid } from "@/components/event-grid";
import { SeatDemo } from "./seat-demo";

const EMAIL = "info@nexlsolutions.com";
const LINKS = [["Search", "#search"], ["Seats", "#seats"], ["Split", "#split"], ["Tickets", "#tickets"], ["Organisers", "#organisers"], ["Questions", "#questions"]] as const;
const EXAMPLES = ["something fun with friends this weekend, under $50", "comedy tonight for 2", "live music close to the stage"];

const faq = (city: string): { q: string; a: string }[] => [
  { q: "What does a ticket cost on top of the price?", a: "A 4% booking fee, shown before you pay. Groups of 4 or more get 5% off the seats. When you split the bill, each friend pays the face value of their own seat." },
  { q: "How does it pick seats?", a: "It looks for seats that sit together for your whole group, then prefers a clear view, the middle of the hall and a short walk to an exit, within your budget. The reason it shows is built from those same checks, so it can't make one up." },
  { q: "What happens if a friend doesn't pay their share?", a: "The seats are held for 15 minutes while everyone pays. If time runs out, the seats go back on sale and anyone who already paid gets their money back." },
  { q: "Can someone copy my ticket?", a: "Each seat has its own signed code, and the gate lets each code in once. A copy shows up as already scanned." },
  { q: "Which AI does the search use?", a: "Claude, by Anthropic. It only reads what you type and turns it into filters like date, group size and budget. The events, prices and seats always come from the ticket system." },
  { q: "Can I buy tickets today?", a: `SeatSense is getting ready to open in ${city}. Until payments are switched on, checkout runs in test mode and no card is charged.` },
];

function Cta({ href = "/discover", children, ghost = false }: { href?: string; children: string; ghost?: boolean }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-3 self-start whitespace-nowrap rounded-full py-2 pl-5 pr-2 text-[15px] font-semibold transition hover:-translate-y-px lg:self-auto ${ghost ? "border border-line-2 bg-panel-2" : "btn-grad"}`}
    >
      {children}
      <span className={`grid size-8 place-items-center rounded-full ${ghost ? "bg-white/10" : "bg-white/20"}`}><ArrowUpRight className="size-4" /></span>
    </Link>
  );
}

function Logo() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo-on-dark.svg" alt="SeatSense" width={140} height={34} className="h-[30px] w-auto" />;
}

/** A real screen of the app, captured with the demo data. */
function Screen({ src, alt, w, h, className = "" }: { src: string; alt: string; w: number; h: number; className?: string }) {
  return (
    <figure className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={w} height={h} loading="lazy" className="h-auto w-full rounded-[26px] shadow-[0_40px_80px_-40px_rgb(219_39_119/0.35)] ring-1 ring-white/10" />
      <figcaption className="mt-3 text-[13px] text-dim">From the app, with sample data</figcaption>
    </figure>
  );
}

function Point({ icon: Icon, title, children }: { icon: typeof Search; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-[#2a0f22] text-[#f472b6]"><Icon className="size-5" strokeWidth={1.75} /></span>
      <div>
        <p className="text-[17px] font-semibold">{title}</p>
        <p className="mt-1 max-w-[44ch] text-[15.5px] leading-relaxed text-muted">{children}</p>
      </div>
    </li>
  );
}

export function Landing({ events, city }: { events: EventCard[]; city: string }) {
  return (
    <div className="lp min-h-dvh overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur">
        <div className="lp-frame flex h-[68px] items-center gap-6">
          <Link href="/" aria-label="SeatSense home"><Logo /></Link>
          <nav aria-label="Main" className="mx-auto hidden gap-8 text-[15px] text-muted lg:flex">
            {LINKS.map(([label, href]) => <a key={href} href={href} className="hover:text-white">{label}</a>)}
          </nav>
          <Link href="/signin" className="ml-auto whitespace-nowrap py-2 text-[15px] font-medium text-muted hover:text-white lg:ml-0">Sign in</Link>
          <span className="hidden sm:block"><Cta>Find events</Cta></span>
        </div>
      </header>

      <main>
        <section id="search" className="glow-top relative pb-20 pt-16 sm:pt-24 lg:pb-28">
          <div className="lp-frame relative">
            <p className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-panel-2 px-3.5 py-1.5 text-[13.5px] text-muted">
              <Sparkles className="size-4 text-brand" /> Tickets for {city}, picked by what you describe
            </p>
            <h1 className="mt-6 max-w-[14ch] text-[48px] font-bold leading-[1.02] tracking-[-0.045em] sm:text-[76px] lg:text-[92px]">
              Describe the night. <span className="text-grad">Get the seats.</span>
            </h1>
            <p className="mt-6 max-w-[58ch] text-[18px] leading-relaxed text-muted sm:text-[20px]">
              Tell SeatSense what you&apos;re in the mood for, who&apos;s coming and what you want to spend. It finds the event, picks seats that sit together, and lets everyone pay their own share.
            </p>
            <form action="/discover" className="search-ring mt-10 flex h-[68px] max-w-[900px] items-center gap-3 rounded-[24px] bg-panel-2 pl-5 pr-2.5 sm:h-[76px] sm:gap-4 sm:pl-6">
              <Sparkles className="size-6 shrink-0 text-brand" strokeWidth={1.75} aria-hidden />
              <input
                name="q"
                aria-label="Describe the night you want"
                placeholder="something fun with friends this weekend, under $50"
                className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-white caret-brand outline-none placeholder:text-dim sm:text-[19px]"
                maxLength={300}
                autoComplete="off"
              />
              <button className="btn-grad flex h-12 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-semibold sm:px-5">
                <Search className="size-[18px]" strokeWidth={2} /> <span className="hidden sm:inline">Find events</span><span className="sm:hidden" aria-hidden>Go</span>
              </button>
            </form>
            <div className="mt-4 flex flex-wrap gap-2 text-[14px]">
              <span className="py-1.5 text-dim">Try:</span>
              {EXAMPLES.map((e) => (
                <Link key={e} href={`/discover?q=${encodeURIComponent(e)}`} className="rounded-full border border-line bg-panel px-3.5 py-1.5 text-muted transition hover:border-line-2 hover:text-white">{e}</Link>
              ))}
            </div>
          </div>
        </section>

        {events.length > 0 && (
          <section className="pb-20 lg:pb-28" aria-labelledby="upcoming">
            <div className="lp-frame">
              <div className="flex items-end justify-between gap-6">
                <h2 id="upcoming" className="text-[28px] font-bold tracking-[-0.03em] sm:text-[34px]">Coming up</h2>
                <Link href="/discover" className="text-[15px] font-semibold text-muted hover:text-white">See all events</Link>
              </div>
              <div className="mt-7"><EventGrid events={events} /></div>
            </div>
          </section>
        )}

        <section id="seats" className="border-y border-line bg-[#0c0a11] py-20 lg:py-28">
          <div className="lp-frame">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <h2 className="lp-h2 max-w-[15ch]">The best seats for your group, <span className="text-grad">with the reason.</span></h2>
              <p className="max-w-[46ch] text-[17px] leading-relaxed text-muted">Pick how many of you are going and a budget. This is the seat picker from the app, running on a hall from our design with its sold seats.</p>
            </div>
            <div className="mt-12"><SeatDemo /></div>
          </div>
        </section>

        <section id="split" className="py-20 lg:py-28">
          <div className="lp-frame grid items-center gap-14 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-24">
            <div>
              <h2 className="lp-h2 max-w-[14ch]">Everyone pays <span className="text-grad">their own seat.</span></h2>
              <p className="mt-6 max-w-[48ch] text-[17px] leading-relaxed text-muted">Pay for your seat and SeatSense holds the rest for your friends. Each of them gets their own pay link.</p>
              <ul className="mt-10 grid gap-7">
                <Point icon={Users} title="Seats held while payments come in">All the seats stay together for 15 minutes, with a countdown everyone can see.</Point>
                <Point icon={Send} title="Pay links by text">Send each friend their link from your phone in one tap. Each friend pays only for their own seat.</Point>
                <Point icon={MessageSquare} title="A nudge for anyone who hasn't paid">See who has paid and who hasn&apos;t, and remind them before time runs out.</Point>
              </ul>
            </div>
            <Screen src="/landing/split.webp" w={780} h={1520} alt="Split with friends: Zara has paid her seat, Hamza and Mehak's seats are held with a countdown" className="mx-auto w-full max-w-[380px]" />
          </div>
        </section>

        <section id="tickets" className="border-y border-line bg-[#0c0a11] py-20 lg:py-28">
          <div className="lp-frame grid items-center gap-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-24">
            <Screen src="/landing/ticket.webp" w={780} h={1520} alt="A mobile ticket with gate, block, row, seats and a QR code for each seat" className="order-2 mx-auto w-full max-w-[380px] lg:order-1" />
            <div className="order-1 lg:order-2">
              <h2 className="lp-h2 max-w-[13ch]">Tickets that just work <span className="text-grad">at the gate.</span></h2>
              <ul className="mt-10 grid gap-7">
                <Point icon={Ticket} title="Everything on one screen">Gate, doors, block, row and seats, with a code for each seat in your group.</Point>
                <Point icon={QrCode} title="One code, one entry">Codes are signed, and the gate lets each one in once. Copies are stopped at the door.</Point>
                <Point icon={Send} title="Send tickets to friends">Share each friend&apos;s ticket so they can walk in on their own. Wallet passes are coming.</Point>
              </ul>
            </div>
          </div>
        </section>

        <section id="organisers" className="py-20 lg:py-28">
          <div className="lp-frame">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-[14px] font-semibold uppercase tracking-[0.14em] text-[#f472b6]">For organisers</p>
                <h2 className="lp-h2 mt-3 max-w-[16ch]">See what fans want <span className="text-grad">before the show.</span></h2>
              </div>
              <Cta href={`mailto:${EMAIL}?subject=${encodeURIComponent("Selling tickets on SeatSense")}`} ghost>List your events</Cta>
            </div>
            <ul className="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
              <Point icon={CalendarPlus} title="Put an event on sale">Set up your hall, its price blocks and the date. Every seat goes on sale when you publish.</Point>
              <Point icon={ChartColumn} title="Sales by block">Tickets sold, revenue and group bookings since launch, block by block.</Point>
              <Point icon={Sparkles} title="What fans ask for">The searches that led to your event, and a suggestion for the block that&apos;s selling slowest.</Point>
              <Point icon={ScanLine} title="Check-in at the gate">Scan tickets with a phone or a handheld scanner. Each ticket gets in once.</Point>
            </ul>
            <Screen src="/landing/sales.webp" w={2880} h={1800} alt="The organiser's sales page: tickets sold, revenue, sales by block, what fans search for and a suggestion" className="mt-14" />
          </div>
        </section>

        <section id="questions" className="border-t border-line bg-[#0c0a11] py-20 lg:py-28">
          <div className="lp-frame grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
            <div>
              <h2 className="lp-h2">Good to know <span className="text-grad">before you book.</span></h2>
              <p className="mt-5 text-[17px] text-muted">Something else? <a href={`mailto:${EMAIL}`} className="font-semibold text-white underline decoration-brand decoration-2 underline-offset-4">Write to us</a></p>
            </div>
            <div className="border-b border-line">
              {faq(city).map((f, i) => (
                <details key={f.q} open={i === 0} className="group border-t border-line">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[18px] font-semibold tracking-tight">
                    {f.q}
                    <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line-2 text-[18px] leading-none transition group-open:rotate-45 group-open:border-brand group-open:bg-brand">+</span>
                  </summary>
                  <p className="max-w-[62ch] pb-6 text-[16.5px] leading-relaxed text-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-frame py-20 lg:py-28">
          <div className="relative overflow-hidden rounded-[32px] border border-[#4a122f] bg-[#1a0b18] px-7 py-14 sm:px-14 lg:py-20">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_90%_at_90%_10%,rgb(219_39_119/0.35),transparent_65%),radial-gradient(50%_80%_at_0%_100%,rgb(124_58_237/0.3),transparent_60%)]" />
            <div className="relative flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="lp-h2 max-w-[15ch]">What are you doing <span className="text-grad">this weekend?</span></h2>
                <p className="mt-6 max-w-[46ch] text-[17px] leading-relaxed text-white/75">Say it the way you&apos;d say it to a friend. SeatSense does the searching.</p>
              </div>
              <Cta>Find events</Cta>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="lp-frame flex flex-col gap-8 py-12 text-[15px] text-muted md:flex-row md:items-start md:justify-between">
          <div>
            <Logo />
            <p className="mt-3">Made by <a href="https://www.nexlsolutions.com" className="font-medium text-white hover:text-brand">Nexl Solutions</a></p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-1">
            {LINKS.map(([label, href]) => <a key={href} href={href} className="py-1.5 hover:text-white">{label}</a>)}
            <Link href="/signin" className="py-1.5 hover:text-white">Sign in</Link>
            <Link href="/privacy" className="py-1.5 hover:text-white">Privacy</Link>
            <Link href="/terms" className="py-1.5 hover:text-white">Terms</Link>
            <a href={`mailto:${EMAIL}`} className="py-1.5 hover:text-white">{EMAIL}</a>
          </nav>
        </div>
        <p className="lp-frame pb-10 text-[13px] text-dim">© 2026 Nexl Solutions LLC. All rights reserved.</p>
      </footer>
    </div>
  );
}
