// LRC (synced lyrics) parsing and playback helpers. Self-contained: no imports.

export interface LrcLine {
  /** Start of the line in milliseconds. */
  timeMs: number;
  /** End of the line: start of the next line, or start + fallback duration. */
  endMs: number;
  text: string;
}

export interface ParsedLrc {
  lines: LrcLine[];
  /** Global offset from an `[offset:+/-ms]` tag. Positive means lyrics appear earlier. */
  offsetMs: number;
  meta: Record<string, string>;
}

const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const META_TAG = /^\[([a-zA-Z]+):(.*)\]$/;
const LAST_LINE_MS = 5000;

function tagToMs(min: string, sec: string, frac: string | undefined): number {
  let fracMs = 0;
  if (frac) fracMs = frac.length === 1 ? Number(frac) * 100 : frac.length === 2 ? Number(frac) * 10 : Number(frac);
  return Number(min) * 60_000 + Number(sec) * 1000 + fracMs;
}

/** Parses LRC text. Lines with several time tags are duplicated; empty lines are kept as pauses. */
export function parseLrc(source: string | null | undefined): ParsedLrc {
  const result: ParsedLrc = { lines: [], offsetMs: 0, meta: {} };
  if (!source) return result;

  const raw: Array<{ timeMs: number; text: string }> = [];
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const times: number[] = [];
    let lastIndex = 0;
    TIME_TAG.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = TIME_TAG.exec(line)) !== null) {
      if (match.index !== lastIndex) break;
      times.push(tagToMs(match[1]!, match[2]!, match[3]));
      lastIndex = TIME_TAG.lastIndex;
    }

    if (times.length === 0) {
      const meta = META_TAG.exec(line);
      if (meta) {
        const key = meta[1]!.toLowerCase();
        const value = meta[2]!.trim();
        result.meta[key] = value;
        if (key === "offset" && /^[+-]?\d+$/.test(value)) result.offsetMs = Number(value);
      }
      continue;
    }

    // Strip inline word timestamps such as <00:12.34> (enhanced LRC).
    const text = line.slice(lastIndex).replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, "").trim();
    for (const timeMs of times) raw.push({ timeMs, text });
  }

  raw.sort((a, b) => a.timeMs - b.timeMs);
  result.lines = raw.map((line, index) => ({
    timeMs: line.timeMs,
    endMs: raw[index + 1]?.timeMs ?? line.timeMs + LAST_LINE_MS,
    text: line.text
  }));
  return result;
}

/**
 * Index of the line active at `positionMs` (binary search), or -1 before the first line.
 * `offsetMs` shifts lyrics: positive values show lines earlier.
 */
export function findLineIndex(lines: readonly LrcLine[], positionMs: number, offsetMs = 0): number {
  const t = positionMs + offsetMs;
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid]!.timeMs <= t) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/** 0..1 progress through the given line, used for the karaoke colour sweep. */
export function lineProgress(line: LrcLine | undefined, positionMs: number, offsetMs = 0): number {
  if (!line) return 0;
  const span = Math.max(1, line.endMs - line.timeMs);
  return Math.min(1, Math.max(0, (positionMs + offsetMs - line.timeMs) / span));
}

/** Lines that contain words, i.e. the ones a singer is expected to sing. */
export function singableLines(lines: readonly LrcLine[]): LrcLine[] {
  return lines.filter((line) => line.text.replace(/[♪♫\s.…-]/g, "").length > 0);
}

/** Serialises lines back to LRC, applying an offset permanently. */
export function formatLrc(lines: readonly Pick<LrcLine, "timeMs" | "text">[], shiftMs = 0): string {
  return lines.map((line) => {
    const t = Math.max(0, line.timeMs - shiftMs);
    const min = Math.floor(t / 60_000);
    const sec = Math.floor((t % 60_000) / 1000);
    const cs = Math.floor((t % 1000) / 10);
    return `[${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(cs).padStart(2, "0")}]${line.text}`;
  }).join("\n");
}
