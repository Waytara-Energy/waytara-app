import * as React from "react";
import { ScrollView, useColorScheme, View } from "react-native";
import { Stack, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
// each from its own file: the package's front door brings all 18 of its fonts into the app
import { Poppins_400Regular } from "@expo-google-fonts/poppins/400Regular";
import { Poppins_500Medium } from "@expo-google-fonts/poppins/500Medium";
import { Poppins_600SemiBold } from "@expo-google-fonts/poppins/600SemiBold";
import { Poppins_700Bold } from "@expo-google-fonts/poppins/700Bold";
import { useFonts } from "@expo-google-fonts/poppins/useFonts";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { LIVE } from "@/data/live/on";
import { StoreProvider } from "@/data/store";
import { AppLock } from "@/ui/app-lock";
import { DialogHost } from "@/ui/dialog";
import { OfflineCard } from "@/ui/offline";
import { splashReady } from "@/ui/splash";
import { LiveCardSync } from "@/ui/live-card";
import { SampleMark } from "@/ui/sample-mark";
import { Button } from "@/ui/buttons";
import { T } from "@/ui/text";
import { useAccent } from "@/ui/look";
import { color, pad, setTheme, space, type Scheme } from "@/ui/tokens";

void SplashScreen.preventAutoHideAsync();

/** Something in a screen went wrong: say so, with the reason (for the report), instead of closing the app. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: color.bg, padding: pad, paddingTop: 96 }}>
      <T s="title2">Something went wrong</T>
      <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
        Press Try again. If it happens again, send us a screenshot of this page from Help.
      </T>
      <ScrollView style={{ marginTop: space.l, maxHeight: 220 }}>
        <T s="footnote" c={color.text3} selectable>
          {`${error.name}: ${error.message}`}
        </T>
      </ScrollView>
      <Button title="Try again" onPress={() => void retry()} style={{ marginTop: space.xl }} />
    </View>
  );
}

export default function Root() {
  // dark or light as the phone is set, in the accent chosen in the profile; set before anything below draws
  const phone = useColorScheme();
  const scheme: Scheme = phone === "light" ? "light" : "dark";
  const accent = useAccent();
  setTheme(scheme, accent);
  const [ready, failed] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold });
  React.useEffect(() => {
    if (ready || failed) splashReady("fonts");
  }, [ready, failed]);
  if (!ready && !failed) return <View style={{ flex: 1, backgroundColor: color.bg }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.bg }}>
      <SafeAreaProvider>
        <StatusBar style={scheme === "dark" ? "light" : "dark"} />
        <StoreProvider>
          {/* a new look draws every screen again in its colours; the account, the charge and the wallet stay as they are */}
          <React.Fragment key={`${scheme}-${accent}`}>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }} />
            {LIVE ? <SampleMark /> : null}
            <LiveCardSync />
            <OfflineCard />
            <DialogHost />
            <AppLock />
          </React.Fragment>
        </StoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
