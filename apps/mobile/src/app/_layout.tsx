import * as React from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { useFonts, Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold } from "@expo-google-fonts/poppins";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StoreProvider } from "@/data/store";

void SplashScreen.preventAutoHideAsync();

export default function Root() {
  const [ready, failed] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold });
  React.useEffect(() => {
    if (ready || failed) void SplashScreen.hideAsync();
  }, [ready, failed]);
  if (!ready && !failed) return <View style={{ flex: 1, backgroundColor: "#000" }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: "#000" }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <StoreProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#000" } }} />
        </StoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
