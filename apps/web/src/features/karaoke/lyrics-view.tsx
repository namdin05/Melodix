import { findLineIndex, lineProgress, type LrcLine } from "@melodix/shared/lrc";
import { cn } from "@/lib/utils";

interface Props {
  lines: readonly LrcLine[];
  positionMs: number;
  offsetMs: number;
  size?: "md" | "xl";
  /** "paper" for the light page, "stage" for the dark TV screen. */
  tone?: "paper" | "stage";
  className?: string;
}

/** Two-line karaoke display: the active line fills left-to-right, the next line waits below. */
export function LyricsView({ lines, positionMs, offsetMs, size = "md", tone = "paper", className }: Props) {
  if (lines.length === 0) return null;
  const index = findLineIndex(lines, positionMs, offsetMs);
  const current = index >= 0 ? lines[index] : undefined;
  const next = lines[index + 1];
  const progress = lineProgress(current, positionMs, offsetMs);
  const upcomingIn = next ? next.timeMs - (positionMs + offsetMs) : Infinity;
  const big = size === "xl";

  const text = current?.text || (index < 0 && upcomingIn < 4000 ? countdown(upcomingIn) : "♪");
  const sung = `${progress * 100}%`;

  return <div className={cn("font-display select-none text-center font-bold leading-snug", className)} aria-live="polite">
    <p className={big ? "text-4xl sm:text-6xl" : "text-2xl sm:text-3xl"}>
      {tone === "paper"
        // A highlighter stroke sweeps under the words as they are sung.
        ? <span
            className="text-ink"
            style={{
              backgroundImage: "linear-gradient(var(--color-highlight), var(--color-highlight))",
              backgroundSize: `${sung} 58%`,
              backgroundPosition: "0 88%",
              backgroundRepeat: "no-repeat"
            }}
          >{text}</span>
        // On the dark stage the sung words themselves turn highlighter yellow.
        : <span
            className="bg-clip-text text-transparent"
            style={{
              backgroundImage: "linear-gradient(var(--color-highlight), var(--color-highlight)), linear-gradient(var(--color-stage-ink), var(--color-stage-ink))",
              backgroundSize: `${sung} 100%, 100% 100%`,
              backgroundRepeat: "no-repeat"
            }}
          >{text}</span>}
    </p>
    <p className={cn("mt-3 font-semibold", tone === "paper" ? "text-muted" : "text-stage-ink/55", big ? "text-2xl sm:text-4xl" : "text-lg sm:text-xl")}>{next?.text || "\u00a0"}</p>
  </div>;
}

function countdown(ms: number) {
  const n = Math.ceil(ms / 1000);
  return "● ".repeat(Math.max(1, Math.min(3, n))).trim();
}
