import { queryKeys } from "@melodix/shared/api-client";
import { scoreLabel } from "@melodix/shared/voice";
import { useQuery } from "@tanstack/react-query";
import { FlatList, Text, View } from "react-native";
import { Button, Card, Muted, Title, styles } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { isMock } from "@/lib/config";
import { mockBackend } from "@/lib/mock";
import { colors } from "@/lib/theme";

export default function MeScreen() {
  const { profile, logout } = useAuth();
  const performances = useQuery({ queryKey: queryKeys.performances(1), queryFn: () => api.performances.mine(1) });

  return <FlatList
    style={styles.screen}
    contentContainerStyle={styles.content}
    ListHeaderComponent={<View style={{ gap: 16 }}>
      <Card>
        <Title style={{ fontSize: 20 }}>{profile?.displayName || "Karaoke singer"}</Title>
        <Muted>{profile?.isAnonymous ? "Guest session – create an account to keep your data." : profile?.email}</Muted>
        <Button title="Sign out" variant="secondary" onPress={() => void logout()} />
      </Card>
      {isMock && <Card>
        <Title style={{ fontSize: 18 }}>Demo data</Title>
        <Muted>Everything is saved on this device only. Resetting puts the demo songs, rooms and people back as they started.</Muted>
        <Button title="Reset demo data" variant="secondary" onPress={() => mockBackend().reset()} />
      </Card>}
      <Title style={{ fontSize: 18 }}>My performances</Title>
    </View>}
    data={performances.data?.data ?? []}
    keyExtractor={(p) => p.id}
    renderItem={({ item }) => <View style={[styles.row, { paddingVertical: 10 }]}>
      <Text style={{ color: colors.primary, fontSize: 24, fontWeight: "900", width: 48 }}>{item.score}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: "600" }} numberOfLines={1}>{item.song.title}</Text>
        <Muted>{scoreLabel(item.score)} · {new Date(item.createdAt).toLocaleDateString()}</Muted>
      </View>
    </View>}
    ListEmptyComponent={performances.isSuccess ? <Muted>No performances yet. Score yourself on the web app's Sing page.</Muted> : undefined}
  />;
}
