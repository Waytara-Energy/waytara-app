import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import { useRouter } from "expo-router";
import { LockKeyhole } from "lucide-react-native";
import { LIVE } from "@/data/live/on";
import { useStore } from "@/data/store";
import { Button } from "./buttons";
import { Empty, Page } from "./page";
import { color } from "./tokens";

/** A page about the driver's own things. On the website its address can be opened directly: then it waits until it is known who this is. */
export function gated(Inside: React.ComponentType) {
  return function Gated() {
    const s = useStore();
    const router = useRouter();
    if (!LIVE || s.signedIn) return <Inside />;
    if (!s.ready)
      return (
        <View style={{ flex: 1, backgroundColor: color.bg, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={color.greenText} />
        </View>
      );
    return (
      <Page title={s.trouble ? "No internet" : "Sign in"} foot={<Button title={s.trouble ? "Try again" : "Sign in"} onPress={() => (s.trouble ? void s.reload() : router.replace("/"))} />}>
        <Empty icon={LockKeyhole} title={s.trouble ? "Your account could not be read" : "Sign in first"} text={s.trouble ? "Check your connection and try again." : "This page shows what is yours."} />
      </Page>
    );
  };
}
