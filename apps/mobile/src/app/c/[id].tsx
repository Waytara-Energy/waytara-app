import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { MapPinOff } from "lucide-react-native";
import { SCAN_TEXT } from "@/data/scan";
import { useStore } from "@/data/store";
import { WaitStep } from "@/screens/start";
import { Button } from "@/ui/buttons";
import { Empty, Page } from "@/ui/page";
import { color } from "@/ui/tokens";

/**
 * https://charge.waytaraenergy.com/c/<charger>: the address in the QR code and, with ?via=tap, in the tag on a charger. Leads to the map page.
 * The bank's page comes back here with ?order=, and a message about a charger with ?show=1: that one only shows it.
 */
export default function Opened() {
  const router = useRouter();
  const s = useStore();
  const { id, via, order, show } = useLocalSearchParams<{ id: string; via?: string; order?: string; show?: string }>();
  const [wrong, setWrong] = React.useState<"unknown" | "other" | "signin" | null>(null);
  const go = React.useEffectEvent(async () => {
    const r = await s.scan(`https://charge.waytaraenergy.com/c/${id}`);
    if (r.kind === "private") return router.replace(`/private/${r.id}`);
    if (r.kind !== "charger") return setWrong(r.kind === "site" ? "unknown" : r.kind);
    s.setAsk({ charger: r.c.id, charge: !show, tap: via === "tap", order });
    if (router.canGoBack()) router.dismissTo("/");
    else router.replace("/");
  });
  React.useEffect(() => {
    if (s.ready) void go();
  }, [s.ready, id]);
  if (!wrong)
    return (
      <View style={{ flex: 1, backgroundColor: color.bg, justifyContent: "center" }}>
        <WaitStep text="Opening the charger" />
      </View>
    );
  return (
    <Page title="Charger" foot={<Button title={wrong === "signin" ? "Sign in" : "Show the map"} onPress={() => router.replace("/")} />}>
      <Empty icon={MapPinOff} title={wrong === "signin" ? "Sign in to see this charger" : "Charger not found"} text={SCAN_TEXT[wrong]} />
    </Page>
  );
}
