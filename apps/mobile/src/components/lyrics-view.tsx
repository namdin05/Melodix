import { findLineIndex, lineProgress, type LrcLine } from "@melodix/shared/lrc";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/lib/theme";

/** Current line with a progress bar underneath, next line below (shared LRC logic). */
export function LyricsView({ lines, positionMs, offsetMs }: { lines: readonly LrcLine[]; positionMs: number; offsetMs: number }) {
  if (lines.length === 0) return null;
  const index = findLineIndex(lines, positionMs, offsetMs);
  const current = index >= 0 ? lines[index] : undefined;
  const next = lines[index + 1];
  const progress = lineProgress(current, positionMs, offsetMs);
  return <View style={s.box} accessibilityLiveRegion="polite">
    <Text style={s.current}>{current?.text || "♪"}</Text>
    <View style={s.track}><View style={[s.fill, { width: `${progress * 100}%` }]} /></View>
    <Text style={s.next}>{next?.text ?? " "}</Text>
  </View>;
}

const s = StyleSheet.create({
  box: { alignItems: "center", gap: 10, paddingVertical: 16 },
  current: { color: colors.text, fontSize: 24, fontWeight: "800", textAlign: "center" },
  track: { height: 4, width: "70%", borderRadius: 2, backgroundColor: "rgba(255,255,255,0.12)", overflow: "hidden" },
  fill: { height: "100%", backgroundColor: colors.accent },
  next: { color: colors.muted, fontSize: 18, textAlign: "center" }
});
