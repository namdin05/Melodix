import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "@/lib/auth";
import { colors } from "@/lib/theme";

void SplashScreen.preventAutoHideAsync();

function Navigation() {
  const { session, profile, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    void SplashScreen.hideAsync();
    const first = segments[0] as string | undefined;
    const publicRoute = first === "(auth)" || first === "join";
    if (!session || !profile) {
      if (!publicRoute) router.replace("/(auth)/login");
    } else if (first === "(auth)") {
      router.replace("/");
    }
  }, [loading, profile, router, segments, session]);

  return <Stack screenOptions={{
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.text,
    contentStyle: { backgroundColor: colors.background }
  }}>
    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    <Stack.Screen name="(auth)" options={{ headerShown: false }} />
    <Stack.Screen name="song/[id]" options={{ title: "Sing" }} />
    <Stack.Screen name="room/[code]" options={{ title: "Room" }} />
    <Stack.Screen name="join/[code]" options={{ title: "Join room" }} />
    <Stack.Screen name="scan" options={{ title: "Scan room code", presentation: "modal" }} />
  </Stack>;
}

export default function RootLayout() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }));
  return <QueryClientProvider client={client}>
    <AuthProvider>
      <StatusBar style="light" />
      <Navigation />
    </AuthProvider>
  </QueryClientProvider>;
}
