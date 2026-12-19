// Voice analysis for karaoke scoring: pitch detection (McLeod Pitch Method) and a
// lightweight "fun score". Self-contained (no imports) and platform-neutral: it only
// needs Float32Array frames, which both the Web Audio API and react-native-audio-api provide.
//
// Melodix plays backing tracks from YouTube, whose audio cannot be read by the app, so the
// score does not compare against the original melody. It rewards singing on the lyric
// lines (coverage), entering on time (timing) and holding notes steadily (stability).

export interface PitchResult {
  /** Fundamental frequency in Hz, or null when the frame is unvoiced. */
  frequency: number | null;
  /** 0..1 confidence of the detected pitch. */
  clarity: number;
}

export function rms(frame: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i]! * frame[i]!;
  return frame.length ? Math.sqrt(sum / frame.length) : 0;
}

/**
 * McLeod Pitch Method on a single frame. Use frames of 1024–2048 samples.
 * Returns null frequency for silence, noise or pitches outside the human voice range.
 */
export function detectPitch(
  frame: ArrayLike<number>,
  sampleRate: number,
  options: { minFrequency?: number; maxFrequency?: number; minClarity?: number; minRms?: number } = {}
): PitchResult {
  const minFrequency = options.minFrequency ?? 70;
  const maxFrequency = options.maxFrequency ?? 1100;
  const minClarity = options.minClarity ?? 0.8;
  const minRms = options.minRms ?? 0.01;
  const n = frame.length;
  if (n < 64 || rms(frame) < minRms) return { frequency: null, clarity: 0 };

  const maxLag = Math.min(n - 1, Math.ceil(sampleRate / minFrequency));
  const minLag = Math.max(2, Math.floor(sampleRate / maxFrequency));
  const nsdf = new Float32Array(maxLag + 1);
  for (let tau = 0; tau <= maxLag; tau++) {
    let acf = 0;
    let m = 0;
    for (let i = 0; i < n - tau; i++) {
      const a = frame[i]!;
      const b = frame[i + tau]!;
      acf += a * b;
      m += a * a + b * b;
    }
    nsdf[tau] = m > 0 ? (2 * acf) / m : 0;
  }

  // Collect the highest peak between each pair of positive zero crossings.
  const peaks: number[] = [];
  let tau = 1;
  while (tau < maxLag && nsdf[tau]! > 0) tau++;
  while (tau < maxLag) {
    while (tau < maxLag && nsdf[tau]! <= 0) tau++;
    let best = -1;
    while (tau < maxLag && nsdf[tau]! > 0) {
      if (tau >= minLag && (best < 0 || nsdf[tau]! > nsdf[best]!)) best = tau;
      tau++;
    }
    if (best > 0) peaks.push(best);
  }
  if (peaks.length === 0) return { frequency: null, clarity: 0 };

  let highest = 0;
  for (const p of peaks) highest = Math.max(highest, nsdf[p]!);
  const threshold = 0.9 * highest;
  const chosen = peaks.find((p) => nsdf[p]! >= threshold)!;

  // Parabolic interpolation around the chosen peak for sub-sample accuracy.
  const y0 = nsdf[chosen - 1] ?? nsdf[chosen]!;
  const y1 = nsdf[chosen]!;
  const y2 = nsdf[chosen + 1] ?? nsdf[chosen]!;
  const denom = y0 - 2 * y1 + y2;
  const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
  const period = chosen + shift;
  const clarity = Math.min(1, y1 - 0.25 * (y0 - y2) * shift);
  const frequency = sampleRate / period;

  if (clarity < minClarity || frequency < minFrequency || frequency > maxFrequency) {
    return { frequency: null, clarity };
  }
  return { frequency, clarity };
}

export const frequencyToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  return `${NOTE_NAMES[((rounded % 12) + 12) % 12]}${Math.floor(rounded / 12) - 1}`;
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

export interface VoiceFrame {
  /** Song position in ms (lyrics offset already applied). */
  timeMs: number;
  rms: number;
  frequency: number | null;
}

export interface ScoringLine { timeMs: number; endMs: number; }

export interface VoiceScore {
  score: number;
  breakdown: { coverage: number; stability: number; timing: number; voicedRatio: number };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
}

/** Voiced = louder than an adaptive threshold above the noise floor. */
function voicedMask(frames: readonly VoiceFrame[]): boolean[] {
  const floor = percentile(frames.map((f) => f.rms), 0.2);
  const threshold = Math.max(0.015, floor * 2.5);
  return frames.map((f) => f.rms >= threshold || (f.frequency !== null && f.rms >= threshold * 0.6));
}

/** Steadiness of held notes: low cents deviation inside notes of 150 ms or longer. */
function stabilityScore(frames: readonly VoiceFrame[], voiced: readonly boolean[]): number {
  const notes: number[][] = [];
  let current: number[] = [];
  let lastMidi: number | null = null;
  let lastTime = -Infinity;
  frames.forEach((frame, i) => {
    const midi = voiced[i] && frame.frequency ? frequencyToMidi(frame.frequency) : null;
    const continues = midi !== null && lastMidi !== null && Math.abs(midi - lastMidi) < 1 && frame.timeMs - lastTime < 120;
    if (!continues && current.length) {
      notes.push(current);
      current = [];
    }
    if (midi !== null) current.push(midi);
    lastMidi = midi;
    lastTime = frame.timeMs;
  });
  if (current.length) notes.push(current);

  const frameMs = frames.length > 1 ? Math.max(1, (frames[frames.length - 1]!.timeMs - frames[0]!.timeMs) / (frames.length - 1)) : 20;
  const minFrames = Math.max(3, Math.round(150 / frameMs));
  let weighted = 0;
  let total = 0;
  for (const note of notes) {
    // Fragments too short to be a held note count as unsteady frames.
    total += note.length;
    if (note.length < minFrames) continue;
    const mean = note.reduce((a, b) => a + b, 0) / note.length;
    const sd = Math.sqrt(note.reduce((a, b) => a + (b - mean) ** 2, 0) / note.length) * 100; // cents
    // ~20 cents of drift (natural vibrato) is fine; 80+ cents is clearly off pitch.
    const s = clamp01(1 - (sd - 20) / 60);
    weighted += s * note.length;
  }
  return total ? weighted / total : 0;
}

/**
 * Scores a performance. Pass the lyric lines that should be sung (see `singableLines` in lrc.ts);
 * with no lines the score relies on stability and how much of the song was sung.
 */
export function scorePerformance(frames: readonly VoiceFrame[], lines: readonly ScoringLine[] = []): VoiceScore {
  if (frames.length === 0) return { score: 0, breakdown: { coverage: 0, stability: 0, timing: 0, voicedRatio: 0 } };
  const voiced = voicedMask(frames);
  const voicedRatio = voiced.filter(Boolean).length / frames.length;
  const stability = stabilityScore(frames, voiced);

  let coverage = 0;
  let timing = 0;
  if (lines.length) {
    let covered = 0;
    let timingSum = 0;
    for (const line of lines) {
      let inLine = 0;
      let voicedInLine = 0;
      let firstVoiced: number | null = null;
      frames.forEach((frame, i) => {
        // Allow a short lead-in before the line starts.
        if (frame.timeMs < line.timeMs - 400 || frame.timeMs >= line.endMs) return;
        if (frame.timeMs >= line.timeMs) inLine++;
        if (voiced[i]) {
          if (frame.timeMs >= line.timeMs) voicedInLine++;
          if (firstVoiced === null) firstVoiced = frame.timeMs;
        }
      });
      if (inLine > 0 && voicedInLine / inLine >= 0.25 && firstVoiced !== null) {
        covered++;
        const delay = Math.abs((firstVoiced as number) - line.timeMs);
        timingSum += clamp01(1 - (delay - 300) / 1200);
      }
    }
    coverage = covered / lines.length;
    // Missed lines count as late entries too.
    timing = timingSum / lines.length;
  }

  const mix = lines.length
    ? 0.45 * coverage + 0.3 * stability + 0.25 * timing
    : 0.7 * stability + 0.3 * clamp01(voicedRatio / 0.4);
  return {
    score: Math.round(100 * clamp01(mix)),
    breakdown: { coverage, stability, timing, voicedRatio }
  };
}

/** Short label for the result screen. */
export function scoreLabel(score: number): string {
  if (score >= 90) return "Superstar!";
  if (score >= 75) return "Amazing";
  if (score >= 60) return "Nice singing";
  if (score >= 40) return "Keep going";
  return "Sing it louder!";
}
