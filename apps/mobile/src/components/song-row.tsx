import type { Song } from "@melodix/shared/types";
import { youtubeThumbnail } from "@melodix/shared/youtube";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/lib/theme";

export function SongRow({ song, onPress, right }: { song: Song; onPress?(): void; right?: React.ReactNode }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]} accessibilityRole="button">
    {song.youtubeVideoId
      ? <Image source={{ uri: youtubeThumbnail(song.youtubeVideoId, "default") }} style={s.thumb} />
      : <View style={[s.thumb, s.placeholder]}><Text style={{ color: colors.muted }}>♪</Text></View>}
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={s.title}>{song.title}</Text>
      <Text numberOfLines={1} style={s.sub}>{song.artist}{song.hasSyncedLyrics ? " · lyrics" : ""}{song.youtubeVideoId ? "" : " · no video"}</Text>
    </View>
    {right}
  </Pressable>;
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  thumb: { width: 64, height: 40, borderRadius: 8, backgroundColor: colors.surfaceRaised },
  placeholder: { alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  sub: { color: colors.muted, fontSize: 13 }
});
