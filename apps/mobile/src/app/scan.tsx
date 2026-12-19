import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, ErrorText, Field, Muted, styles } from "@/components/ui";
import { parseRoomCode } from "@/lib/api";

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState("");
  const [error, setError] = useState("");
  const handled = useRef(false);

  const go = (value: string) => {
    const code = parseRoomCode(value);
    if (!code) { setError("That is not a Melodix room code."); return; }
    handled.current = true;
    router.replace(`/join/${code}`);
  };

  return <View style={styles.screen}>
    {permission?.granted
      ? <CameraView style={s.camera} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => { if (!handled.current) go(data); }} />
      : <View style={[styles.content, { alignItems: "stretch" }]}>
          <Muted>Allow the camera to scan the QR code shown on the room's TV screen.</Muted>
          <Button title="Allow camera" onPress={() => void requestPermission()} />
        </View>}
    <View style={styles.content}>
      <Field label="Or type the room code" value={manual} onChangeText={(t) => setManual(t.toUpperCase())} autoCapitalize="characters" maxLength={6} />
      <ErrorText>{error}</ErrorText>
      <Button title="Continue" variant="secondary" onPress={() => go(manual)} disabled={manual.length !== 6} />
    </View>
  </View>;
}

const s = StyleSheet.create({ camera: { width: "100%", aspectRatio: 1 } });
