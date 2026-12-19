import { DEMO_ROOM_CODE, DEMO_USERS } from "@melodix/shared/mock";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { mockBackend } from "@/lib/mock";
import { colors, radius } from "@/lib/theme";
import { Button, ErrorText, Muted, styles } from "./ui";

const PEOPLE = [
  { user: DEMO_USERS.admin, about: "Admin. Hosts the birthday room and manages songs and tags." },
  { user: DEMO_USERS.lan, about: "Has four songs saved and is singing in the birthday room now." },
  { user: DEMO_USERS.thao, about: "Nothing saved yet, so you see what a new singer sees." }
];

/** Mock mode only: sign in as one of the seeded people instead of typing an email. */
export function DemoAccounts() {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const signInAs = async (userId: string) => {
    setPending(userId);
    setError("");
    try {
      // The root layout sends signed-in people to the home tab.
      await mockBackend().auth.signInAs(userId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(null);
    }
  };
  const reset = () => {
    mockBackend().reset();
    setStatus("Demo data reset.");
  };

  return <View style={{ gap: 10, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, borderRadius: radius.lg, padding: 16 }}>
    <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 17, fontWeight: "700" }}>Sign in with a demo account</Text>
    <Muted>No database is connected yet. Songs, rooms and scores are saved on this device only.</Muted>
    {PEOPLE.map(({ user, about }) => <Pressable
      key={user.id}
      accessibilityRole="button"
      accessibilityLabel={`${user.displayName}. ${about}`}
      disabled={pending !== null}
      onPress={() => void signInAs(user.id)}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.md,
        borderWidth: 1, borderColor: pressed ? colors.primary : colors.border, backgroundColor: pressed ? colors.primarySoft : colors.surface
      })}
    >
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 16 }}>{user.displayName.slice(0, 1).toUpperCase()}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15 }}>{user.displayName}</Text>
        <Muted>{about}</Muted>
      </View>
      {pending === user.id && <ActivityIndicator color={colors.primary} />}
    </Pressable>)}
    <ErrorText>{error}</ErrorText>
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 4 }}>
      <Button small variant="ghost" title="Join the birthday room as a guest" onPress={() => router.push(`/join/${DEMO_ROOM_CODE}`)} />
      <Button small variant="ghost" title="Reset demo data" onPress={reset} />
    </View>
    {status ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{status}</Text> : null}
  </View>;
}
