"use client";

import { useState } from "react";
import { Share2, WalletCards } from "lucide-react";
import { Cover } from "./cover";

export type TicketCardProps = {
  title: string;
  venue: string;
  date: string;
  gate: string;
  doors: string;
  block: string;
  row: string;
  seats: string;
  cover: string;
  holderLine: string;
  codes: { code: string; seat: string; svg: string }[];
  shareBase: string;
  /** Which wallets are connected (SS-23). */
  wallet: { apple: boolean; google: boolean };
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11.5px] text-[#77708a]">{label}</p>
      <p className="text-[15.5px] font-semibold text-[#0f0b17]">{value}</p>
    </div>
  );
}

/** The mobile ticket from the SeatSense design: event art, seat details, perforation and a scannable code per seat. */
export function TicketCard(p: TicketCardProps) {
  const [i, setI] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [walletOpen, setWalletOpen] = useState(false);
  const cur = p.codes[i]!;
  const wallets = [p.wallet.apple && { name: "Apple Wallet", href: `/api/wallet/apple/${cur.code}` }, p.wallet.google && { name: "Google Wallet", href: `/api/wallet/google/${cur.code}` }].filter((w): w is { name: string; href: string } => Boolean(w));

  async function share() {
    const text = `Your SeatSense tickets for ${p.title}\n${p.codes.map((c) => `${c.seat}: ${p.shareBase}/t/${c.code}`).join("\n")}`;
    try {
      if (navigator.share) await navigator.share({ title: "SeatSense tickets", text });
      else {
        await navigator.clipboard.writeText(text);
        setNote("Ticket links copied. Send each friend their seat.");
      }
    } catch {
      /* share sheet closed */
    }
  }

  return (
    <div>
      <article data-testid="ticket" className="overflow-hidden rounded-[26px]">
        <Cover cover={p.cover} className="h-[190px]" iconClass="-right-6 -top-4 size-[150px]" />
        <div className="bg-[#f3eff9] px-5 pb-5 pt-5 text-[#0f0b17]">
          <h2 className="text-[23px] font-bold tracking-[-0.02em]">{p.title}</h2>
          <p className="text-[13px] text-[#77708a]">{p.venue}</p>
          <div className="mt-4 grid grid-cols-3 gap-y-3.5">
            <Field label="Date" value={p.date} />
            <Field label="Gate" value={p.gate} />
            <Field label="Doors" value={p.doors} />
            <Field label="Block" value={p.block} />
            <Field label="Row" value={p.row} />
            <Field label="Seats" value={p.seats} />
          </div>
          <div className="relative -mx-5 my-5 h-0">
            <span className="absolute -left-[11px] -top-[11px] size-[22px] rounded-full bg-bg" />
            <span className="absolute inset-x-[18px] top-0 border-t-2 border-dashed border-[#cfc8db]" />
            <span className="absolute -right-[11px] -top-[11px] size-[22px] rounded-full bg-bg" />
          </div>
          <div className="flex items-center gap-5">
            <div className="shrink-0 rounded-[14px] bg-white p-3">
              <div className="size-[148px] [&>svg]:size-full" role="img" aria-label={`QR code for seat ${cur.seat}`} dangerouslySetInnerHTML={{ __html: cur.svg }} />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] text-[#77708a]">{p.holderLine}</p>
              <p className="mt-1 text-[15px] font-semibold">Scan at Gate {p.gate}</p>
              <p className="mt-1 text-[13px] leading-snug text-[#77708a]">Brightness boosts at entry</p>
              <p className="mt-1 break-all font-mono text-[12px] tracking-[0.08em] text-[#77708a]" data-testid="ticket-code">{cur.code}</p>
              {p.codes.length > 1 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {p.codes.map((c, j) => (
                    <button key={c.code} onClick={() => setI(j)} aria-pressed={j === i} className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${j === i ? "bg-[#0f0b17] text-white" : "bg-[#e3ddec] text-[#4b4458]"}`}>
                      {c.seat}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </article>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button onClick={share} className="flex h-[46px] items-center justify-center gap-2 rounded-full border border-line-2 bg-panel-2 text-[15px] font-semibold">
          <Share2 className="size-[18px]" strokeWidth={1.75} /> Send to friends
        </button>
        {wallets.length === 1 ? (
          <a href={wallets[0]!.href} className="flex h-[46px] items-center justify-center gap-2 rounded-full border border-line-2 bg-panel-2 text-[15px] font-semibold">
            <WalletCards className="size-[18px]" strokeWidth={1.75} /> Add to Wallet
          </a>
        ) : (
          <button
            onClick={() => (wallets.length ? setWalletOpen((o) => !o) : setNote("Wallet passes switch on once the Apple and Google Wallet accounts are connected. Your QR code works at the gate today."))}
            aria-expanded={wallets.length ? walletOpen : undefined}
            className="flex h-[46px] items-center justify-center gap-2 rounded-full border border-line-2 bg-panel-2 text-[15px] font-semibold"
          >
            <WalletCards className="size-[18px]" strokeWidth={1.75} /> Add to Wallet
          </button>
        )}
      </div>
      {walletOpen && wallets.length > 1 && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          {wallets.map((w) => (
            <a key={w.name} href={w.href} className="flex h-[42px] items-center justify-center rounded-full bg-white text-[14px] font-semibold text-[#0f0b17]">
              {w.name}
            </a>
          ))}
        </div>
      )}
      {wallets.length > 0 && p.codes.length > 1 && <p className="mt-2 text-center text-[12px] text-dim">Adds the pass for seat {cur.seat}. Pick another seat above for its pass.</p>}
      {note && <p className="mt-3 text-center text-[12.5px] text-muted">{note}</p>}
    </div>
  );
}
