import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Screen, T } from "../components/ui";
import { api, type EventItem } from "../lib/api";
import { colors, font } from "../lib/theme";

/** Discover: describe the night you want, then book on the website (same seat picker and checkout). */
export default function Events() {
  const [q, setQ] = useState("");
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const search = useCallback(async (query: string) => {
    try {
      setEvents((await api.events(query)).events);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load events.");
    }
  }, []);
  useEffect(() => void search(""), [search]);

  return (
    <Screen>
      <View style={{ padding: 20, paddingBottom: 8 }}>
        <T accessibilityRole="header" style={s.h1}>Discover</T>
        <TextInput
          accessibilityLabel="Describe the night you want"
          placeholder="Live music this weekend under $50"
          placeholderTextColor={colors.dim}
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => search(q)}
          returnKeyType="search"
          style={s.input}
        />
        {error && <T style={{ color: colors.danger, marginTop: 10 }}>{error}</T>}
      </View>
      <FlatList
        data={events ?? []}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 12 }}
        ListEmptyComponent={events ? <T style={{ color: colors.muted }}>Nothing matches yet. Try fewer words.</T> : undefined}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(item.url)} style={s.card}>
            <T style={{ color: colors.brandSoft, fontSize: 12.5, fontFamily: font.semibold, textTransform: "uppercase", letterSpacing: 0.6 }}>{item.category}</T>
            <T style={{ fontFamily: font.bold, fontSize: 18, marginTop: 4 }}>{item.title}</T>
            <T style={{ color: colors.muted, fontSize: 14, marginTop: 2 }}>{item.date} · {item.venue}</T>
            <T style={{ fontFamily: font.semibold, marginTop: 10 }}>From {item.from}</T>
          </Pressable>
        )}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  h1: { fontFamily: font.bold, fontSize: 26, letterSpacing: -0.8 },
  input: { marginTop: 14, height: 50, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel, paddingHorizontal: 18, color: colors.text, fontFamily: font.regular, fontSize: 15 },
  card: { backgroundColor: colors.panel, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: colors.line },
});
