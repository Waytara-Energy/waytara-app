import { ActivityIndicator, View } from "react-native";
import { Redirect, Stack, useRouter } from "expo-router";
import { LIVE, SERVER } from "@/data/live/on";
import { useSample } from "@/data/live/sample";
import { ManageProvider } from "@/data/manage-store";
import { color } from "@/ui/tokens";

/** Charger management, the app's second mode. On WayTara's own Supabase it shows the sites the person runs; elsewhere it is the design with
 * made-up data, which on the website only WayTara's test numbers may open. */
export default function ManageLayout() {
  const router = useRouter();
  const sample = useSample();
  if (SERVER)
    return (
      <ManageProvider home={() => router.dismissTo("/")}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }} />
      </ManageProvider>
    );
  if (LIVE && sample.may === null)
    return (
      <View style={{ flex: 1, backgroundColor: color.bg, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color={color.greenText} />
      </View>
    );
  if (LIVE && !sample.may) return <Redirect href="/" />;
  return (
    <ManageProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }} />
    </ManageProvider>
  );
}
