import { formatRelativeTime } from "@melodix/shared/format";
import type { RoomSummary } from "@melodix/shared/types";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button, Card, Title } from "@/components/ui";
import { useMyRooms } from "@/features/use-room";
import { colors, radius } from "@/lib/theme";

const COLLAPSED_COUNT = 5;

/** "Your rooms" on the Rooms tab: rooms the person hosts or has joined, open ones first. */
export function MyRooms() {
  const rooms = useMyRooms();
  const [expanded, setExpanded] = useState(false);
  const list = rooms.data ?? [];

  if (list.length === 0) {
    if (!rooms.error) return null;
    return <View style={[s.row, { gap: 8 }]}>
      <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 14, flexShrink: 1 }}>Your rooms could not be loaded.</Text>
      <Button small variant="ghost" title="Try again" onPress={() => void rooms.refetch()} />
    </View>;
  }

  const visible = expanded ? list : list.slice(0, COLLAPSED_COUNT);
  return <Card style={{ gap: 4 }}>
    <Title style={{ fontSize: 18, marginBottom: 4 }}>Your rooms</Title>
    {visible.map((summary) => <RoomRow key={summary.room.id} summary={summary} />)}
    {list.length > COLLAPSED_COUNT && <Button small variant="ghost" title={expanded ? "Show fewer rooms" : `Show all ${list.length} rooms`} onPress={() => setExpanded((v) => !v)} />}
  </Card>;
}

function RoomRow({ summary }: { summary: RoomSummary }) {
  const { room, me, nowPlaying } = summary;
  const open = room.status === "open";
  const host = me.role === "host";
  return <Pressable
    accessibilityRole="button"
    accessibilityHint="Opens the room"
    onPress={() => router.push(`/room/${room.code}`)}
    style={({ pressed }) => [s.row, s.pressable, pressed && { backgroundColor: colors.surfaceRaised }]}
  >
    <RoomTile open={open} playing={Boolean(nowPlaying)} />
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <View style={[s.row, { gap: 8 }]}>
        <Text numberOfLines={1} style={[s.name, !open && { color: colors.muted }]}>{room.name}</Text>
        <Text style={[s.badge, host ? s.hostBadge : s.guestBadge]}>{host ? "Host" : "Guest"}</Text>
      </View>
      <Text numberOfLines={2} style={s.status}><RoomStatus summary={summary} /></Text>
    </View>
    <Text style={s.code}>{room.code}</Text>
    <Text aria-hidden style={s.chevron}>›</Text>
  </Pressable>;
}

/** Live rooms show a small level meter, like the TV screen. */
function RoomTile({ open, playing }: { open: boolean; playing: boolean }) {
  if (open && playing) {
    return <View style={[s.tile, { backgroundColor: colors.stage, flexDirection: "row", alignItems: "flex-end", gap: 3, paddingBottom: 11 }]}>
      {[10, 18, 14].map((height, i) => <View key={i} style={{ width: 5, height, borderRadius: 3, backgroundColor: colors.highlight }} />)}
    </View>;
  }
  return <View style={[s.tile, { backgroundColor: open ? colors.primarySoft : colors.surfaceRaised }]}>
    <Text style={{ fontSize: 18, color: open ? colors.primary : colors.muted }}>♪</Text>
  </View>;
}

function RoomStatus({ summary: { room, queuedCount, nowPlaying } }: { summary: RoomSummary }) {
  if (room.status === "closed") return `Closed ${formatRelativeTime(room.closedAt ?? room.createdAt)}`;
  if (nowPlaying) {
    const more = queuedCount === 0 ? "" : `, then ${queuedCount === 1 ? "1 more song" : `${queuedCount} more songs`}`;
    return <><Text style={{ color: colors.text, fontWeight: "600" }}>{nowPlaying.song.title}</Text>{`, sung by ${nowPlaying.singerName}${more}`}</>;
  }
  if (queuedCount === 0) return "Nothing queued yet";
  return `${queuedCount === 1 ? "1 song" : `${queuedCount} songs`} in the queue`;
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  pressable: { paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: radius.md },
  tile: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  name: { color: colors.text, fontSize: 16, fontWeight: "700", flexShrink: 1 },
  badge: { fontSize: 12, fontWeight: "600", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  hostBadge: { color: colors.primary, backgroundColor: colors.primarySoft },
  guestBadge: { color: colors.muted, backgroundColor: colors.surfaceRaised },
  status: { color: colors.muted, fontSize: 14 },
  code: { color: colors.muted, fontSize: 13, fontWeight: "700", letterSpacing: 1.5 },
  chevron: { color: colors.muted, fontSize: 22, marginLeft: -4 }
});
