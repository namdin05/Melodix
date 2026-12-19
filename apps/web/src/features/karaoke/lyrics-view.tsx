import { findLineIndex, lineProgress, type LrcLine } from "@melodix/shared/lrc";
import { cn } from "@/lib/utils";

interface Props {
  lines: readonly LrcLine[];
  positionMs: number;
  offsetMs: number;
  size?: "md" | "xl";
  className?: string;
}

/** Two-line karaoke display: the active line fills left-to-right, the next line waits below. */
export function LyricsView({ lines, positionMs, offsetMs, size = "md", className }: Props) {
  if (lines.length === 0) return null;
  const index = findLineIndex(lines, positionMs, offsetMs);
  const current = index >= 0 ? lines[index] : undefined;
  const next = lines[index + 1];
  const progress = lineProgress(current, positionMs, offsetMs);
  const upcomingIn = next ? next.timeMs - (positionMs + offsetMs) : Infinity;
  const big = size === "xl";

  return <div className={cn("select-none text-center font-bold leading-tight", className)} aria-live="polite">
    <p
      className={cn("bg-clip-text text-transparent transition-[background-size]", big ? "text-4xl sm:text-6xl" : "text-2xl sm:text-3xl")}
      style={{
        backgroundImage: "linear-gradient(90deg, #60a5fa 0%, #c084fc 100%), linear-gradient(90deg, #f8fafc, #f8fafc)",
        backgroundSize: `${progress * 100}% 100%, 100% 100%`,
        backgroundRepeat: "no-repeat"
      }}
    >
      {current?.text || (index < 0 && upcomingIn < 4000 ? countdown(upcomingIn) : "♪")}
    </p>
    <p className={cn("mt-3 text-slate-400", big ? "text-2xl sm:text-4xl" : "text-lg sm:text-xl")}>{next?.text || "\u00a0"}</p>
  </div>;
}

function countdown(ms: number) {
  const n = Math.ceil(ms / 1000);
  return "● ".repeat(Math.max(1, Math.min(3, n))).trim();
}
