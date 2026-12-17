import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { MapPinOff } from "lucide-react-native";
import { readScan, SCAN_TEXT } from "@/data/scan";
import { useStore } from "@/data/store";
import { Button } from "@/ui/buttons";
import { Empty, Page } from "@/ui/page";
import { color } from "@/ui/tokens";

/** https://charge.waytaraenergy.com/c/<charger>: the address in the QR code and, with ?via=tap, in the tag on a charger. Leads to the map page. */
export default function Opened() {
  const router = useRouter();
  const s = useStore();
  const { id, via } = useLocalSearchParams<{ id: string; via?: string }>();
  const r = readScan(`https://charge.waytaraenergy.com/c/${id}`);
  const found = r.kind === "charger" ? r.c.id : null;
  const go = React.useEffectEvent(() => {
    if (!found) return;
    s.setAsk({ charger: found, charge: true, tap: via === "tap" });
    if (router.canGoBack()) router.dismissTo("/");
    else router.replace("/");
  });
  React.useEffect(() => go(), [found]);
  if (found) return <View style={{ flex: 1, backgroundColor: color.bg }} />;
  return (
    <Page title="Charger" foot={<Button title="Show the map" onPress={() => router.replace("/")} />}>
      <Empty icon={MapPinOff} title="Charger not found" text={SCAN_TEXT.unknown} />
    </Page>
  );
}
