import { Redirect } from "expo-router";
import { View } from "react-native";
import { useSession } from "../lib/session";
import { colors } from "../lib/theme";

export default function Index() {
  const { session, ready } = useSession();
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return <Redirect href={session ? "/tickets" : "/signin"} />;
}
