import { ActivityIndicator, View } from "react-native";
import { Redirect, Stack } from "expo-router";
import { LIVE } from "@/data/live/on";
import { useSample } from "@/data/live/sample";
import { ManageProvider } from "@/data/manage-store";
import { color } from "@/ui/tokens";

/** Charger management, the app's second mode. DESIGN ONLY, with made-up data: on the website only WayTara's test numbers may open it. */
export default function ManageLayout() {
  const sample = useSample();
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
