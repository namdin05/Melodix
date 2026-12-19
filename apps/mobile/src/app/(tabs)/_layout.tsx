import { Tabs } from "expo-router";
import { type ColorValue, Text } from "react-native";
import { colors } from "@/lib/theme";

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ color, fontSize: 18 }}>{glyph}</Text>;

export default function TabsLayout() {
  return <Tabs screenOptions={{
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.text,
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.muted,
    sceneStyle: { backgroundColor: colors.background }
  }}>
    <Tabs.Screen name="index" options={{ title: "Rooms", tabBarIcon: icon("🎉") }} />
    <Tabs.Screen name="songs" options={{ title: "Songs", tabBarIcon: icon("🎵") }} />
    <Tabs.Screen name="library" options={{ title: "Library", tabBarIcon: icon("📚") }} />
    <Tabs.Screen name="me" options={{ title: "Me", tabBarIcon: icon("🎤") }} />
  </Tabs>;
}
