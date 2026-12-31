import { Redirect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Qr } from "../components/qr";
import { Button, Screen, T } from "../components/ui";
import { api, ApiError, type TicketGroup } from "../lib/api";
import { useSession } from "../lib/session";
import { colors, font } from "../lib/theme";

export default function Tickets() {
  const { session, signOut } = useSession();
  const [data, setData] = useState<{ tickets: TicketGroup[]; manageUrl: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      setData(await api.tickets(session.token));
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return void signOut();
      setError(e instanceof Error ? e.message : "Couldn't load your tickets.");
    } finally {
      setLoading(false);
    }
  }, [session, signOut]);

  useEffect(() => void load(), [load]);
  if (!session) return <Redirect href="/signin" />;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 22 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.brandSoft} />}>
        <View style={s.head}>
          <T accessibilityRole="header" style={s.h1}>Your tickets</T>
          <Pressable onPress={signOut} accessibilityRole="button">
            <T style={{ color: colors.muted, fontSize: 14 }}>Sign out</T>
          </Pressable>
        </View>
        {error && <T style={{ color: colors.danger }}>{error}</T>}
        {data && data.tickets.length === 0 && (
          <View style={s.empty}>
            <T style={{ fontFamily: font.semibold, fontSize: 16 }}>No tickets yet</T>
            <T style={{ color: colors.muted, marginTop: 4, textAlign: "center" }}>Find an event in Discover and book your seats.</T>
          </View>
        )}
        {data?.tickets.map((g) => <TicketCard key={g.orderId} g={g} />)}
        {data && data.tickets.length > 0 && <Button kind="ghost" label="Send or manage tickets" onPress={() => WebBrowser.openBrowserAsync(data.manageUrl)} />}
      </ScrollView>
    </Screen>
  );
}

function TicketCard({ g }: { g: TicketGroup }) {
  const [i, setI] = useState(0);
  const cur = g.codes[i] ?? g.codes[0]!;
  return (
    <View style={s.card} accessibilityLabel={`Ticket for ${g.title}`}>
      <View style={s.cover}>
        <T style={s.title}>{g.title}</T>
        <T style={{ color: "#ffffffcc", fontSize: 13 }}>{g.venue}</T>
      </View>
      <View style={s.paper}>
        <View style={s.grid}>
          <Field label="Date" value={g.date} />
          <Field label="Gate" value={g.gate} />
          <Field label="Doors" value={g.doors} />
          <Field label="Block" value={g.block} />
          <Field label="Row" value={g.row} />
          <Field label="Seats" value={g.seats} />
        </View>
        <View style={s.perf} />
        <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
          <View style={{ backgroundColor: "#fff", padding: 10, borderRadius: 14 }}>
            <Qr value={cur.qr} size={150} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ color: colors.ink, fontFamily: font.semibold }}>Scan at Gate {g.gate}</T>
            <T style={{ color: colors.inkMuted, fontSize: 13, marginTop: 2 }}>Seat {cur.seat}</T>
            <T selectable style={{ color: colors.inkMuted, fontSize: 12, marginTop: 4, letterSpacing: 1 }}>{cur.code}</T>
            {g.codes.length > 1 && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                {g.codes.map((c, j) => (
                  <Pressable key={c.code} onPress={() => setI(j)} accessibilityState={{ selected: j === i }} style={[s.chip, j === i && { backgroundColor: colors.ink }]}>
                    <T style={{ fontSize: 12, fontFamily: font.semibold, color: j === i ? "#fff" : "#4b4458" }}>{c.seat}</T>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </View>
        {(cur.appleWallet || cur.googleWallet) && (
          <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
            {cur.appleWallet && <WalletLink label="Apple Wallet" url={cur.appleWallet} />}
            {cur.googleWallet && <WalletLink label="Google Wallet" url={cur.googleWallet} />}
          </View>
        )}
      </View>
    </View>
  );
}

function WalletLink({ label, url }: { label: string; url: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => Linking.openURL(url)} style={s.wallet}>
      <T style={{ color: "#fff", fontFamily: font.semibold, fontSize: 14 }}>Add to {label}</T>
    </Pressable>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ width: "33.33%", marginBottom: 12 }}>
      <T style={{ color: colors.inkMuted, fontSize: 11.5 }}>{label}</T>
      <T style={{ color: colors.ink, fontFamily: font.semibold, fontSize: 15 }}>{value}</T>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  h1: { fontFamily: font.bold, fontSize: 26, letterSpacing: -0.8 },
  empty: { backgroundColor: colors.panel, borderRadius: 20, padding: 24, alignItems: "center", borderWidth: 1, borderColor: colors.line },
  card: { borderRadius: 26, overflow: "hidden" },
  cover: { backgroundColor: colors.violet, padding: 20, paddingTop: 56, gap: 2 },
  title: { fontFamily: font.bold, fontSize: 23, color: "#fff", letterSpacing: -0.5 },
  paper: { backgroundColor: colors.paper, padding: 20 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  perf: { borderTopWidth: 2, borderStyle: "dashed", borderColor: "#cfc8db", marginVertical: 14 },
  chip: { backgroundColor: "#e3ddec", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  wallet: { flex: 1, height: 44, borderRadius: 999, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" },
});
