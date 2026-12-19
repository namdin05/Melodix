import { detectPitch, frequencyToMidi, midiToNoteName, scorePerformance, type VoiceFrame } from "../src/voice";

const SR = 44_100;
function sine(freq: number, n = 2048, amp = 0.3) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR) + 0.1 * amp * Math.sin((4 * Math.PI * freq * i) / SR);
  return out;
}
function seeded(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
}

describe("detectPitch", () => {
  it.each([110, 220, 440, 659.25])("detects %d Hz within 1%%", (f) => {
    const { frequency, clarity } = detectPitch(sine(f), SR);
    expect(frequency).not.toBeNull();
    expect(Math.abs(frequency! - f) / f).toBeLessThan(0.01);
    expect(clarity).toBeGreaterThan(0.9);
  });

  it("returns null for silence and white noise", () => {
    expect(detectPitch(new Float32Array(2048), SR).frequency).toBeNull();
    const rand = seeded(7);
    const noise = Float32Array.from({ length: 2048 }, () => (rand() * 2 - 1) * 0.3);
    expect(detectPitch(noise, SR).frequency).toBeNull();
  });

  it("names notes", () => {
    expect(midiToNoteName(frequencyToMidi(440))).toBe("A4");
    expect(midiToNoteName(frequencyToMidi(261.63))).toBe("C4");
  });
});

describe("scorePerformance", () => {
  const lines = [0, 1, 2, 3].map((i) => ({ timeMs: 1000 + i * 3000, endMs: 3500 + i * 3000 }));
  const frameMs = 25;
  const totalMs = 14_000;

  function frames(singer: (t: number) => { rms: number; frequency: number | null }): VoiceFrame[] {
    const out: VoiceFrame[] = [];
    for (let t = 0; t < totalMs; t += frameMs) out.push({ timeMs: t, ...singer(t) });
    return out;
  }
  const onLine = (t: number) => lines.some((l) => t >= l.timeMs && t < l.endMs);

  it("scores a steady, on-time singer highly", () => {
    const result = scorePerformance(frames((t) => onLine(t) ? { rms: 0.2, frequency: 220 } : { rms: 0.002, frequency: null }), lines);
    expect(result.breakdown.coverage).toBe(1);
    expect(result.breakdown.timing).toBeGreaterThan(0.95);
    expect(result.breakdown.stability).toBeGreaterThan(0.95);
    expect(result.score).toBeGreaterThanOrEqual(95);
  });

  it("penalises wobbly pitch and missed lines", () => {
    const rand = seeded(3);
    const result = scorePerformance(frames((t) => {
      if (t > 7000 || !onLine(t)) return { rms: 0.002, frequency: null };
      return { rms: 0.2, frequency: 220 * 2 ** ((rand() - 0.5) * 1.6 / 12) };
    }), lines);
    expect(result.breakdown.coverage).toBe(0.5);
    expect(result.breakdown.stability).toBeLessThan(0.65);
    expect(result.score).toBeLessThan(60);
  });

  it("scores silence as zero and works without lyrics", () => {
    expect(scorePerformance(frames(() => ({ rms: 0.001, frequency: null })), lines).score).toBe(0);
    expect(scorePerformance([]).score).toBe(0);
    const noLyrics = scorePerformance(frames((t) => t % 2000 < 1200 ? { rms: 0.2, frequency: 330 } : { rms: 0.002, frequency: null }));
    expect(noLyrics.score).toBeGreaterThan(80);
  });
});
