"use client";

import { useState } from "react";
import { Megaphone } from "lucide-react";

/** Promote copies the public event link; bundles arrive after the MVP (spec section 5). */
export function SalesActions({ kind }: { kind: "promote" | "bundle" }) {
  const [note, setNote] = useState<string | null>(null);
  if (kind === "promote")
    return (
      <span className="relative">
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(window.location.origin + "/");
            setNote("Event link copied");
            setTimeout(() => setNote(null), 2500);
          }}
          className="btn-grad flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-semibold"
        >
          <Megaphone className="size-[18px]" strokeWidth={1.75} /> Promote
        </button>
        {note && <span className="absolute right-0 top-12 whitespace-nowrap text-[12.5px] text-muted">{note}</span>}
      </span>
    );
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button onClick={() => setNote("Bundles are the next feature after the MVP. This suggestion is saved for when they ship.")} className="btn-grad h-11 rounded-full px-5 text-[15px] font-semibold">
        Create bundle
      </button>
      {note && <span className="text-[13px] text-white/70">{note}</span>}
    </div>
  );
}
