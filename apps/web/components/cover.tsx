import { BookOpen, MicVocal, Music, Smile, Sparkles, Trophy, Utensils, type LucideIcon } from "lucide-react";

const COVERS: Record<string, { icon: LucideIcon; bg: string }> = {
  mic: { icon: MicVocal, bg: "radial-gradient(90% 120% at 92% 0%, #e0337f 0%, transparent 60%), linear-gradient(110deg, #7c3aed 0%, #8a2fb8 45%, #b02a7f 100%)" },
  trophy: { icon: Trophy, bg: "radial-gradient(70% 90% at 85% 10%, #22c55e 0%, transparent 65%), linear-gradient(160deg, #0ea5e9 0%, #0d9488 45%, #134e4a 75%, #1e1b4b 100%)" },
  smile: { icon: Smile, bg: "radial-gradient(70% 100% at 90% 20%, #ef4444 0%, transparent 60%), linear-gradient(160deg, #f59e0b 0%, #ea580c 45%, #9a3412 75%, #4c0519 100%)" },
  music: { icon: Music, bg: "radial-gradient(70% 100% at 90% 50%, #f97316 0%, transparent 60%), linear-gradient(120deg, #ec4899 0%, #be185d 40%, #7c2d12 85%)" },
  food: { icon: Utensils, bg: "radial-gradient(80% 110% at 95% 10%, #4338ca 0%, transparent 60%), linear-gradient(120deg, #14b8a6 0%, #0f766e 35%, #3730a3 80%, #1e1b4b 100%)" },
  book: { icon: BookOpen, bg: "radial-gradient(80% 110% at 90% 10%, #3b82f6 0%, transparent 60%), linear-gradient(120deg, #a855f7 0%, #6d28d9 45%, #312e81 90%)" },
};

export function MatchBadge({ score, size = "md" }: { score: number; size?: "md" | "lg" }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full bg-[#1b1530]/85 font-semibold text-white backdrop-blur ${size === "lg" ? "px-4 py-1.5 text-[20px]" : "px-2.5 py-1 text-[13px]"}`}>
      <Sparkles className={size === "lg" ? "size-5" : "size-3.5"} strokeWidth={2} /> {score}% match
    </span>
  );
}

/** Gradient event art with a large outline icon, as on the SeatSense designs. */
export function Cover({ cover, score, className = "", iconClass = "" }: { cover: string; score?: number | null; className?: string; iconClass?: string }) {
  const c = COVERS[cover] ?? COVERS["mic"]!;
  const Icon = c.icon;
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: c.bg }}>
      <Icon className={`absolute text-white/30 ${iconClass || "-right-3 -top-3 size-[150px]"}`} strokeWidth={1.4} aria-hidden />
      {score != null && (
        <div className="absolute bottom-3.5 left-4">
          <MatchBadge score={score} />
        </div>
      )}
    </div>
  );
}
