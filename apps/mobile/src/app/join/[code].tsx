import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";
import { Button, ErrorText, Field, Muted, Title, styles } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/** Deep link target (melodix://join/ABC234) and scanner destination. Guests need only a name. */
export default function JoinScreen() {
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const code = (raw ?? "").toUpperCase();
  const { session, profile, signInAsGuest } = useAuth();
  const [name, setName] = useState(profile?.displayName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const join = async () => {
    setError("");
    setBusy(true);
    try {
      if (!session) await signInAsGuest(name.trim());
      await api.rooms.join({ code, displayName: name.trim() });
      router.replace(`/room/${code}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Muted>Room</Muted>
    <Title style={{ fontSize: 34, letterSpacing: 6 }}>{code}</Title>
    <Field label="Your name" value={name} onChangeText={setName} maxLength={40} autoFocus placeholder="Shown next to your songs" />
    <ErrorText>{error}</ErrorText>
    <Button title="Join and pick songs" onPress={() => void join()} loading={busy} disabled={!name.trim()} />
    {!session && <Muted>No account needed to join.</Muted>}
  </ScrollView>;
}
