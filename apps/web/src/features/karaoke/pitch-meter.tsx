import { midiToNoteName } from "@melodix/shared/voice";
import { Mic } from "lucide-react";
import { cn } from "@/lib/utils";

/** Live microphone level and detected note. */
export function PitchMeter({ level, midi, className }: { level: number; midi: number | null; className?: string }) {
  return <div className={cn("flex items-center gap-3 rounded-2xl border border-border bg-surface/80 px-3 py-2", className)}>
    <Mic className={cn("size-4", level > 0.1 ? "text-emerald-400" : "text-muted")} />
    <div className="h-2 w-28 overflow-hidden rounded-full bg-white/10" role="meter" aria-label="Microphone level" aria-valuenow={Math.round(level * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-blue-400 transition-[width] duration-75" style={{ width: `${level * 100}%` }} />
    </div>
    <span className="w-10 text-right font-mono text-sm tabular-nums text-slate-300">{midi === null ? "—" : midiToNoteName(midi)}</span>
  </div>;
}
