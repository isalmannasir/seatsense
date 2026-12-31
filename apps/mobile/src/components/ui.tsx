import { router, usePathname } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type TextStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, font } from "../lib/theme";

export function T({ children, style, ...p }: { children: ReactNode; style?: TextStyle | TextStyle[]; numberOfLines?: number; selectable?: boolean; accessibilityRole?: "header" }) {
  return (
    <Text {...p} style={[{ color: colors.text, fontFamily: font.regular, fontSize: 15 }, style as TextStyle]}>
      {children}
    </Text>
  );
}

export function Button({ label, onPress, busy, kind = "primary" }: { label: string; onPress: () => void; busy?: boolean; kind?: "primary" | "ghost" }) {
  return (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={({ pressed }) => [s.btn, kind === "primary" ? s.btnPrimary : s.btnGhost, (pressed || busy) && { opacity: 0.7 }]}>
      <T style={{ fontFamily: font.semibold, fontSize: 16 }}>{busy ? "One moment…" : label}</T>
    </Pressable>
  );
}

const TABS = [
  { href: "/tickets", label: "Tickets" },
  { href: "/events", label: "Discover" },
] as const;

/** A screen with the bottom tab bar from the SeatSense design. */
export function Screen({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <View style={{ flex: 1 }}>{children}</View>
      <View style={s.tabs}>
        {TABS.map((t) => (
          <Pressable key={t.href} accessibilityRole="tab" accessibilityState={{ selected: path === t.href }} onPress={() => router.replace(t.href)} style={s.tab}>
            <T style={{ fontFamily: font.semibold, fontSize: 14, color: path === t.href ? colors.brandSoft : colors.dim }}>{t.label}</T>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  btn: { height: 50, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  btnPrimary: { backgroundColor: colors.brand },
  btnGhost: { backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.line },
  tabs: { flexDirection: "row", borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.panel },
  tab: { flex: 1, alignItems: "center", paddingVertical: 14 },
});
