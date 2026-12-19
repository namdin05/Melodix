import { Link } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { DemoAccounts } from "@/components/demo-accounts";
import { Button, ErrorText, Field, Muted, Title, styles } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { isMock } from "@/lib/config";
import { colors } from "@/lib/theme";

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try { await login(email.trim(), password); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.screen}>
    <ScrollView contentContainerStyle={[styles.content, { flexGrow: 1, justifyContent: "center" }]} keyboardShouldPersistTaps="handled">
      <View style={{ gap: 6, marginBottom: 12 }}>
        <Text style={{ alignSelf: "flex-start", backgroundColor: colors.highlight, color: colors.text, fontWeight: "800", fontSize: 16, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>Melodix</Text>
        <Title style={{ fontSize: 30 }}>Grab the mic</Title>
        <Muted>Sign in to keep your library, rooms and recordings.</Muted>
      </View>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
      <ErrorText>{error}</ErrorText>
      <Button title="Sign in" onPress={() => void submit()} loading={busy} disabled={!email || !password} />
      <Link href="/(auth)/register" asChild><Button title="Create an account" variant="ghost" /></Link>
      <Link href="/scan" asChild><Button title="Join a room as a guest" variant="secondary" /></Link>
      {isMock && <DemoAccounts />}
    </ScrollView>
  </KeyboardAvoidingView>;
}
