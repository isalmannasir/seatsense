import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, T } from "../components/ui";
import { API_URL } from "../lib/api";
import { useSession } from "../lib/session";
import { colors, font } from "../lib/theme";

export default function SignIn() {
  const { signIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      router.replace("/tickets");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.wrap}>
        <T style={s.logo}>SeatSense</T>
        <T accessibilityRole="header" style={s.h1}>Your tickets, in your pocket</T>
        <T style={{ color: colors.muted, marginTop: 6 }}>Sign in with your SeatSense account.</T>
        <View style={{ marginTop: 28, gap: 12 }}>
          <TextInput accessibilityLabel="Email" placeholder="Email" placeholderTextColor={colors.dim} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} style={s.input} />
          <TextInput accessibilityLabel="Password" placeholder="Password" placeholderTextColor={colors.dim} secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} onSubmitEditing={submit} style={s.input} />
          {error && <T style={{ color: colors.danger, fontSize: 14 }}>{error}</T>}
          <Button label="Sign in" onPress={submit} busy={busy} />
        </View>
        <Pressable onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/signup`)} style={{ marginTop: 22, alignSelf: "center" }}>
          <T style={{ color: colors.brandSoft, fontFamily: font.semibold }}>New here? Create an account</T>
        </Pressable>
        <Pressable onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/forgot`)} style={{ marginTop: 12, alignSelf: "center" }}>
          <T style={{ color: colors.muted, fontSize: 14 }}>Forgot your password?</T>
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 24, justifyContent: "center" },
  logo: { fontFamily: font.bold, fontSize: 18, color: colors.brandSoft, marginBottom: 18 },
  h1: { fontFamily: font.bold, fontSize: 30, letterSpacing: -0.8, lineHeight: 34 },
  input: { height: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel, paddingHorizontal: 16, color: colors.text, fontFamily: font.regular, fontSize: 16 },
});
