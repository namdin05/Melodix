import { router } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";
import { MyRooms } from "@/components/my-rooms";
import { Button, Card, ErrorText, Field, Muted, Title, styles } from "@/components/ui";
import { api, parseRoomCode } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function RoomsScreen() {
  const { profile } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? profile?.email?.split("@")[0] ?? "");
  const [roomName, setRoomName] = useState("Karaoke night");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState("");

  const run = async (kind: "create" | "join") => {
    setError("");
    setBusy(kind);
    try {
      const result = kind === "create"
        ? await api.rooms.create({ name: roomName.trim(), displayName: displayName.trim() })
        : await api.rooms.join({ code: parseRoomCode(code) ?? code.trim().toUpperCase(), displayName: displayName.trim() });
      router.push(`/room/${result.data.room.code}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Muted>Open a room on the TV (web app), then queue songs from your phone.</Muted>
    <MyRooms />
    <Field label="Your name in rooms" value={displayName} onChangeText={setDisplayName} maxLength={40} />
    <Card>
      <Title style={{ fontSize: 18 }}>Join a room</Title>
      <Button title="Scan QR code" onPress={() => router.push("/scan")} />
      <Field label="…or type the code" value={code} onChangeText={(t) => setCode(t.toUpperCase())} autoCapitalize="characters" maxLength={6} placeholder="ABC234" />
      <Button title="Join" variant="secondary" onPress={() => void run("join")} loading={busy === "join"} disabled={code.trim().length !== 6 || !displayName.trim()} />
    </Card>
    <Card>
      <Title style={{ fontSize: 18 }}>Host a room</Title>
      <Field label="Room name" value={roomName} onChangeText={setRoomName} maxLength={80} />
      <Button title="Create room" onPress={() => void run("create")} loading={busy === "create"} disabled={!roomName.trim() || !displayName.trim()} />
    </Card>
    <ErrorText>{error}</ErrorText>
  </ScrollView>;
}
