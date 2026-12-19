import { findLineIndex, formatLrc, lineProgress, parseLrc, singableLines } from "../src/lrc";

const SAMPLE = `[ti:Nơi Này Có Anh]
[offset:+200]
[00:12.50]Em là ai từ đâu bước đến nơi đây
[00:17.3][01:02.30]Dịu dàng chân phương
[00:20.123]<00:20.12>Em <00:20.80>là
[00:25.00]
`;

describe("parseLrc", () => {
  it("parses tags, fractions, repeated timestamps and metadata", () => {
    const lrc = parseLrc(SAMPLE);
    expect(lrc.meta.ti).toBe("Nơi Này Có Anh");
    expect(lrc.offsetMs).toBe(200);
    expect(lrc.lines.map((l) => l.timeMs)).toEqual([12_500, 17_300, 20_123, 25_000, 62_300]);
    expect(lrc.lines[1]!.endMs).toBe(20_123);
    expect(lrc.lines[2]!.text).toBe("Em là");
    expect(lrc.lines.at(-1)!.endMs).toBe(67_300);
  });

  it("returns an empty result for missing input", () => {
    expect(parseLrc(null).lines).toEqual([]);
  });
});

describe("playback helpers", () => {
  const { lines } = parseLrc(SAMPLE);
  it("finds the active line with binary search and offset", () => {
    expect(findLineIndex(lines, 0)).toBe(-1);
    expect(findLineIndex(lines, 12_500)).toBe(0);
    expect(findLineIndex(lines, 17_000)).toBe(0);
    expect(findLineIndex(lines, 17_000, 500)).toBe(1);
    expect(findLineIndex(lines, 99_000)).toBe(4);
  });
  it("computes line progress", () => {
    expect(lineProgress(lines[0], 12_500)).toBe(0);
    expect(lineProgress(lines[0], 30_000)).toBe(1);
    expect(lineProgress(lines[0], 14_900)).toBeCloseTo(0.5, 1);
  });
  it("filters singable lines and formats back", () => {
    expect(singableLines(lines)).toHaveLength(4);
    expect(formatLrc([{ timeMs: 62_300, text: "a" }], 300)).toBe("[01:02.00]a");
  });
});
