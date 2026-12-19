import { queryKeys } from "@melodix/shared/api-client";
import type { QueueItem, RoomControlMessage, Song } from "@melodix/shared/types";
import { useQuery } from "@tanstack/react-query";
import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, Text, TextInput, View } from "react-native";
import { SongRow } from "@/components/song-row";
import { Button, Card, ErrorText, Muted, Title, styles } from "@/components/ui";
import { useRoomChannel, useRoomState } from "@/features/use-room";
import { api } from "@/lib/api";
import { config, isMock } from "@/lib/config";
import { colors } from "@/lib/theme";
import { ApiError } from "@melodix/shared/api-client";

/** Phone remote: see the queue, add songs, and (host) control the TV screen. */
export default function RoomScreen() {
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const code = (raw ?? "").toUpperCase();
  const state = useRoomState(code);
  const room = state.data?.room;
  const isHost = state.data?.me.role === "host";
  const [screenPlaying, setScreenPlaying] = useState<boolean | null>(null);
  const send = useRoomChannel(room?.id, code, (m: RoomControlMessage) => { if (m.type === "time") setScreenPlaying(m.playing); });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setError("");
    setBusy(key);
    try { await fn(); await state.refetch(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  if (state.isLoading) return <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />;
  if (state.error instanceof ApiError && state.error.status === 404) return <Redirect href={`/join/${code}`} />;
  if (!state.data || !room) return <View style={styles.content}><ErrorText>Unable to load this room.</ErrorText></View>;

  const { queue, me } = state.data;
  const playing = queue.find((i) => i.status === "playing") ?? null;
  const upNext = queue.filter((i) => i.status === "queued");
  const closed = room.status === "closed";

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Stack.Screen options={{ title: room.name }} />
    <View style={[styles.row, { justifyContent: "space-between" }]}>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800", letterSpacing: 4 }}>{room.code}</Text>
      <Button small variant="secondary" title="Invite" onPress={() => void Share.share({ message: `Join my karaoke room: ${config.webUrl}/join/${room.code}` })} />
    </View>
    {closed && <Muted>This room is closed.</Muted>}

    <Card>
      <Muted>Now singing</Muted>
      {playing
        ? <View><Title style={{ fontSize: 18 }}>{playing.song.title}</Title><Muted>{playing.song.artist} · {playing.singerName}</Muted></View>
        : <Muted>{upNext.length ? (isHost ? "Start from here or the TV screen." : "Waiting for the host.") : "Queue is empty."}</Muted>}
      {isHost && !closed && <View style={[styles.row, { flexWrap: "wrap" }]}>
        {!playing && <Button small title="Start" disabled={!upNext.length} loading={busy === "advance"} onPress={() => void run("advance", () => api.rooms.advance(room.id, { fromItemId: null }))} />}
        {playing && <>
          <Button small variant="secondary" title={screenPlaying === false ? "Play" : "Pause"} onPress={() => send(screenPlaying === false ? { type: "play" } : { type: "pause" })} />
          <Button small variant="secondary" title="Next song" loading={busy === "skip"} onPress={() => void run("skip", () => api.rooms.advance(room.id, { fromItemId: playing.id, skip: true }))} />
        </>}
      </View>}
      {isHost && (isMock
        ? <Muted style={{ fontSize: 12 }}>Demo data: this room is saved on this phone only, so a TV cannot open it yet.</Muted>
        : <Muted style={{ fontSize: 12 }}>Open {config.webUrl.replace(/^https?:\/\//, "")}/room/{room.code}/screen on the TV.</Muted>)}
    </Card>

    <Card>
      <Title style={{ fontSize: 18 }}>Up next ({upNext.length})</Title>
      {upNext.length === 0 && <Muted>Nothing queued yet.</Muted>}
      {upNext.map((item, index) => <QueueRow key={item.id} item={item} index={index} total={upNext.length} mine={item.requestedBy === me.userId} isHost={isHost}
        busy={busy === item.id}
        onMove={(to) => void run(item.id, () => api.rooms.move(room.id, item.id, to))}
        onRemove={() => void run(item.id, () => api.rooms.remove(room.id, item.id))} />)}
    </Card>

    {!closed && <AddSong onAdd={(song) => void run(`add:${song.id}`, () => api.rooms.enqueue(room.id, { songId: song.id }))} pendingId={busy?.startsWith("add:") ? busy.slice(4) : null} />}
    <ErrorText>{error}</ErrorText>
    {isHost && !closed && <Button title="Close room" variant="ghost" onPress={() => Alert.alert("Close room?", "Everyone will leave the queue.", [
      { text: "Cancel", style: "cancel" },
      { text: "Close", style: "destructive", onPress: () => void run("close", () => api.rooms.close(room.id)) }
    ])} />}
  </ScrollView>;
}

function QueueRow({ item, index, total, mine, isHost, busy, onMove, onRemove }: {
  item: QueueItem; index: number; total: number; mine: boolean; isHost: boolean; busy: boolean; onMove(to: number): void; onRemove(): void;
}) {
  const icon = (label: string, glyph: string, onPress: () => void, disabled = false) =>
    <Pressable accessibilityLabel={label} onPress={onPress} disabled={disabled || busy} hitSlop={8} style={{ padding: 6, opacity: disabled || busy ? 0.3 : 1 }}>
      <Text style={{ color: colors.text, fontSize: 16 }}>{glyph}</Text>
    </Pressable>;
  return <View style={[styles.row, { paddingVertical: 6 }]}>
    <Text style={{ color: colors.muted, width: 18 }}>{index + 1}</Text>
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.text, fontWeight: "600" }} numberOfLines={1}>{item.song.title}</Text>
      <Text style={{ color: mine ? colors.primary : colors.muted, fontSize: 12 }} numberOfLines={1}>{item.song.artist} · {item.singerName}{mine ? " (you)" : ""}</Text>
    </View>
    {isHost && icon("Move up", "▲", () => onMove(index), index === 0)}
    {isHost && icon("Move down", "▼", () => onMove(index + 2), index === total - 1)}
    {(isHost || mine) && icon("Remove", "✕", onRemove)}
  </View>;
}

function AddSong({ onAdd, pendingId }: { onAdd(song: Song): void; pendingId: string | null }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t); }, [q]);
  const filters = { q: debounced, playable: true, limit: 15 };
  const results = useQuery({ queryKey: queryKeys.catalog(filters), queryFn: ({ signal }) => api.songs.catalog(filters, signal) });
  return <Card>
    <Title style={{ fontSize: 18 }}>Add a song</Title>
    <TextInput value={q} onChangeText={setQ} placeholder="Search title or artist" placeholderTextColor={colors.placeholder} style={styles.input} accessibilityLabel="Search songs to add" />
    {results.data?.data.map((song) => <SongRow key={song.id} song={song}
      right={<Button small title={pendingId === song.id ? "…" : "Add"} disabled={pendingId === song.id} onPress={() => onAdd(song)} />} />)}
    {results.data && results.data.data.length === 0 && <Muted>No karaoke-ready songs match.</Muted>}
  </Card>;
}
