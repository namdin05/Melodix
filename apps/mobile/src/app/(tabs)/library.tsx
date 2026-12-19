import { queryKeys } from "@melodix/shared/api-client";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, FlatList, Text, View } from "react-native";
import { SongRow } from "@/components/song-row";
import { Muted, styles } from "@/components/ui";
import { api } from "@/lib/api";
import { colors } from "@/lib/theme";

export default function LibraryScreen() {
  const filters = { sort: "recently_sung", limit: 50 };
  const query = useQuery({ queryKey: queryKeys.library(filters), queryFn: ({ signal }) => api.library.list(filters, signal) });
  return <View style={styles.screen}>
    {query.isLoading && <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />}
    <FlatList
      data={query.data?.data ?? []}
      keyExtractor={(s) => s.userSongId}
      contentContainerStyle={{ padding: 16 }}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.border }} />}
      renderItem={({ item }) => <SongRow song={item} onPress={() => router.push(`/song/${item.id}`)}
        right={<Text style={{ color: colors.muted, fontSize: 12 }}>{item.favorite ? "★ " : ""}{item.preferredKey ?? item.defaultKey ?? ""}{item.timesSung ? ` · ${item.timesSung}×` : ""}</Text>} />}
      ListEmptyComponent={query.isSuccess ? <Muted style={{ textAlign: "center", marginTop: 24 }}>Your library is empty. Add songs from the Songs tab.</Muted> : undefined}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    />
  </View>;
}
