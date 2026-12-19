import { queryKeys } from "@melodix/shared/api-client";
import { parseLrc } from "@melodix/shared/lrc";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { LyricsView } from "@/components/lyrics-view";
import { Button, Card, ErrorText, Muted, Title, styles } from "@/components/ui";
import { YouTubePlayer, type YouTubePlayerHandle } from "@/components/youtube-player";
import { api } from "@/lib/api";
import { colors } from "@/lib/theme";

export default function SongScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const client = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.song(id), queryFn: ({ signal }) => api.songs.detail(id, signal), enabled: Boolean(id) });
  const song = query.data?.data;
  const lyrics = useMemo(() => parseLrc(song?.lyricsLrc), [song?.lyricsLrc]);
  const player = useRef<YouTubePlayerHandle>(null);
  const [clock, setClock] = useState({ ms: 0, at: Date.now(), playing: false });
  const [nudge, setNudge] = useState(0);
  const [error, setError] = useState("");

  const addToLibrary = useMutation({
    mutationFn: () => api.library.add(id),
    onSuccess: () => { void client.invalidateQueries({ queryKey: queryKeys.libraryAll }); void client.invalidateQueries({ queryKey: queryKeys.song(id) }); },
    onError: (e) => setError(e.message)
  });

  // The WebView reports time every 250 ms; render between reports with a light interpolation.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!clock.playing) return;
    const timer = setInterval(() => setNow(Date.now()), 80);
    return () => clearInterval(timer);
  }, [clock.playing]);
  const positionMs = clock.ms + (clock.playing ? now - clock.at : 0);
  const offsetMs = (song?.lyricsOffsetMs ?? 0) + lyrics.offsetMs + nudge;

  if (query.isLoading) return <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />;
  if (!song) return <View style={styles.content}><ErrorText>Unable to load this song.</ErrorText></View>;

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <Stack.Screen options={{ title: song.title }} />
    <View>
      <Title>{song.title}</Title>
      <Muted>{song.artist}{song.defaultKey ? ` · key ${song.defaultKey}` : ""}</Muted>
    </View>
    {song.youtubeVideoId
      ? <YouTubePlayer ref={player} videoId={song.youtubeVideoId}
          onTime={(seconds, playing) => setClock({ ms: seconds * 1000, at: Date.now(), playing })}
          onError={() => setError("This video cannot be played in the app (the owner may block embedding).")} />
      : <Card><Muted>No karaoke video for this song yet.</Muted></Card>}
    {lyrics.lines.length > 0 && <Card style={{ paddingVertical: 4 }}>
      <LyricsView lines={lyrics.lines} positionMs={positionMs} offsetMs={offsetMs} />
      <View style={[styles.row, { justifyContent: "center" }]}>
        <Button small variant="secondary" title="− 0.25s" onPress={() => setNudge((n) => n - 250)} />
        <Text style={{ color: colors.muted, minWidth: 64, textAlign: "center" }}>{(nudge / 1000).toFixed(2)}s</Text>
        <Button small variant="secondary" title="+ 0.25s" onPress={() => setNudge((n) => n + 250)} />
      </View>
    </Card>}
    <ErrorText>{error}</ErrorText>
    {!song.inLibrary && <Button title="Add to my library" variant="secondary" loading={addToLibrary.isPending} onPress={() => addToLibrary.mutate()} />}
    <Muted style={{ fontSize: 12 }}>Voice scoring is available on the web app for now; it comes to the phone app with a development build.</Muted>
  </ScrollView>;
}
