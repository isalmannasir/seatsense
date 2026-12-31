"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, XCircle } from "lucide-react";
import type { CheckInResult } from "@seatsense/core";
import { checkInAction } from "./actions";

type Detector = { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> };
declare global {
  interface Window { BarcodeDetector?: new (o: { formats: string[] }) => Detector }
}

export function Scanner({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [camera, setCamera] = useState<"off" | "on" | "unsupported">("off");
  const [busy, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const last = useRef<{ v: string; t: number }>({ v: "", t: 0 });

  function submit(value: string, fromCamera = false) {
    const v = value.trim();
    if (!v) return;
    // The camera sees the same code many times a second; send it once.
    if (fromCamera && v === last.current.v && Date.now() - last.current.t < 3000) return;
    last.current = { v, t: Date.now() };
    start(async () => {
      setResult(await checkInAction(eventId, v));
      router.refresh();
      if (input.current) input.current.value = "";
      input.current?.focus();
    });
  }

  useEffect(() => {
    if (camera !== "on") return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    (async () => {
      if (!window.BarcodeDetector) return setCamera("unsupported");
      const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (!video.current) return;
      video.current.srcObject = stream;
      await video.current.play();
      timer = setInterval(async () => {
        const codes = await detector.detect(video.current!).catch(() => []);
        if (codes[0]) submit(codes[0].rawValue, true);
      }, 300);
    })().catch(() => setCamera("unsupported"));
    return () => {
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  return (
    <div className="mt-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(input.current?.value ?? "");
        }}
        className="flex gap-3"
      >
        <input
          ref={input}
          autoFocus
          name="code"
          aria-label="Ticket code"
          placeholder="Scan or type the ticket code"
          autoComplete="off"
          className="h-[52px] min-w-0 flex-1 rounded-full border border-line-2 bg-panel-2 px-5 text-[16px] outline-none placeholder:text-dim focus:border-brand/60"
        />
        <button disabled={busy} className="btn-grad h-[52px] rounded-full px-6 text-[16px] font-semibold disabled:opacity-60" data-testid="check-in">
          Check in
        </button>
      </form>
      <button type="button" onClick={() => setCamera(camera === "on" ? "off" : "on")} className="mt-3 flex items-center gap-2 text-[14px] font-semibold text-muted hover:text-white">
        <Camera className="size-4" /> {camera === "on" ? "Stop camera" : "Scan with camera"}
      </button>
      {camera === "unsupported" && <p className="mt-2 text-[13px] text-muted">This browser can&rsquo;t read QR codes from the camera. Use a handheld scanner or type the code printed under the QR.</p>}
      {camera === "on" && <video ref={video} muted playsInline className="mt-4 aspect-video w-full rounded-[20px] bg-black object-cover" />}
      {result && (
        <div
          role="status"
          data-testid="check-in-result"
          className={`mt-6 flex items-start gap-3 rounded-[22px] border px-5 py-4 text-[15px] ${result.ok ? "border-[#1f3d2b] bg-[#0f2418]" : "border-[#5b1636] bg-[#3a0e27]"}`}
        >
          {result.ok ? <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-[#5cc283]" /> : <XCircle className="mt-0.5 size-6 shrink-0 text-[#f472b6]" />}
          <div>
            <p className="text-[18px] font-bold">{result.ok ? "Let in" : "Stop"}</p>
            <p className="text-muted">{result.ok ? `${result.holder} · ${result.seat}` : result.detail}</p>
          </div>
        </div>
      )}
    </div>
  );
}
