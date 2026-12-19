import { router } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";
import { Button, ErrorText, Field, Muted, Title, styles } from "@/components/ui";
import { useAuth } from "@/lib/auth";

export default function RegisterScreen() {
  const { register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    setBusy(true);
    try {
      const { needsEmailConfirmation } = await register(email.trim(), password, name.trim());
      if (needsEmailConfirmation) setMessage("Check your email to confirm your account, then sign in.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { flexGrow: 1, justifyContent: "center" }]} keyboardShouldPersistTaps="handled">
    <Title style={{ fontSize: 28 }}>Create account</Title>
    <Field label="Display name" value={name} onChangeText={setName} maxLength={100} />
    <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
    <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
    <ErrorText>{error}</ErrorText>
    {message ? <Muted>{message}</Muted> : null}
    <Button title="Create account" onPress={() => void submit()} loading={busy} disabled={!email || !password} />
    <Button title="Back to sign in" variant="ghost" onPress={() => router.back()} />
  </ScrollView>;
}
