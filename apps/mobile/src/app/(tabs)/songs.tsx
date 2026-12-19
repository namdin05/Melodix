import { queryKeys } from "@melodix/shared/api-client";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { SongRow } from "@/components/song-row";
import { Muted, styles } from "@/components/ui";
import { api } from "@/lib/api";
import { colors } from "@/lib/theme";

export default function SongsScreen() {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [playable, setPlayable] = useState(true);
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t); }, [q]);
  const filters = { q: debounced, playable: playable || undefined, limit: 30 };
  const query = useQuery({ queryKey: queryKeys.catalog(filters), queryFn: ({ signal }) => api.songs.catalog(filters, signal) });

  return <View style={styles.screen}>
    <View style={{ padding: 16, gap: 10 }}>
      <TextInput value={q} onChangeText={setQ} placeholder="Search songs (no accents needed)" placeholderTextColor={colors.placeholder} style={styles.input} accessibilityLabel="Search songs" />
      <Pressable onPress={() => setPlayable((v) => !v)} accessibilityRole="switch" accessibilityState={{ checked: playable }}>
        <Text style={{ color: playable ? colors.primary : colors.muted }}>{playable ? "☑" : "☐"} Only songs with a karaoke video</Text>
      </Pressable>
    </View>
    {query.isLoading && <ActivityIndicator color={colors.primary} />}
    <FlatList
      data={query.data?.data ?? []}
      keyExtractor={(s) => s.id}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.border }} />}
      renderItem={({ item }) => <SongRow song={item} onPress={() => router.push(`/song/${item.id}`)} />}
      ListEmptyComponent={query.isSuccess ? <Muted style={{ textAlign: "center", marginTop: 24 }}>No songs found.</Muted> : undefined}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    />
  </View>;
}
