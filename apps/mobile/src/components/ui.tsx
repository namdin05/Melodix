import type { ReactNode } from "react";
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type PressableProps, type StyleProp,
  type TextInputProps, type TextStyle, type ViewStyle
} from "react-native";
import { colors, radius } from "@/lib/theme";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({ title, onPress, variant = "primary", loading, disabled, style, small, ...rest }: {
  title: string; variant?: Variant; loading?: boolean; small?: boolean; style?: StyleProp<ViewStyle>;
} & Omit<PressableProps, "style" | "children">) {
  const off = disabled || loading;
  return <Pressable
    accessibilityRole="button"
    onPress={onPress}
    disabled={off}
    style={({ pressed }) => [styles.button, small && styles.small, buttonVariants[variant], pressed && { opacity: 0.8 }, off && { opacity: 0.5 }, style]}
    {...rest}
  >
    {loading ? <ActivityIndicator color={onFill(variant) ? colors.onPrimary : colors.text} /> : <Text style={[styles.buttonText, onFill(variant) && { color: colors.onPrimary }, variant === "ghost" && { color: colors.muted }]}>{title}</Text>}
  </Pressable>;
}

const onFill = (variant: Variant) => variant === "primary" || variant === "danger";

const buttonVariants: Record<Variant, ViewStyle> = {
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  ghost: { backgroundColor: "transparent" },
  danger: { backgroundColor: colors.danger }
};

export function Field({ label, ...props }: { label: string } & TextInputProps) {
  return <View style={{ gap: 6 }}>
    <Text style={styles.label}>{label}</Text>
    <TextInput placeholderTextColor={colors.placeholder} style={styles.input} {...props} />
  </View>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.title, style]}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.muted, style]}>{children}</Text>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <Text accessibilityRole="alert" style={styles.error}>{children}</Text> : null;
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 16 },
  button: { minHeight: 48, borderRadius: radius.md, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  small: { minHeight: 38, paddingHorizontal: 12, borderRadius: radius.sm },
  buttonText: { color: colors.text, fontWeight: "600", fontSize: 15 },
  label: { color: colors.muted, fontSize: 13, fontWeight: "500" },
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 14, fontSize: 16 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: 16, gap: 12 },
  title: { color: colors.text, fontSize: 22, fontWeight: "700" },
  muted: { color: colors.muted, fontSize: 14 },
  error: { color: colors.danger, fontSize: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 }
});
