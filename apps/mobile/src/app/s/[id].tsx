import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { MapPinOff } from "lucide-react-native";
import { plugText, rupees } from "@/data/chargers";
import { SCAN_TEXT, type Scanned } from "@/data/scan";
import { useStore } from "@/data/store";
import { Dial } from "@/screens/chargers";
import { WaitStep } from "@/screens/start";
import { Button, Press } from "@/ui/buttons";
import { Empty, Group, Page } from "@/ui/page";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** https://charge.waytaraenergy.com/s/<site>: the code the owner shows for the whole site. Every charger there, to choose the one the car stands at. */
export default function Site() {
  const router = useRouter();
  const s = useStore();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [r, setR] = React.useState<Scanned | null>(null);
  const look = React.useEffectEvent(() => void s.scan(`https://charge.waytaraenergy.com/s/${id}`).then(setR));
  React.useEffect(() => {
    if (s.ready) look();
  }, [s.ready, id]);
  if (!r)
    return (
      <Page title="Site">
        <WaitStep text="Opening the site" />
      </Page>
    );
  if (r.kind !== "site")
    return (
      <Page title="Site" foot={<Button title="Show the map" onPress={() => router.replace("/")} />}>
        <Empty icon={MapPinOff} title="Site not found" text={r.kind === "signin" ? SCAN_TEXT.signin : SCAN_TEXT.unknown} />
      </Page>
    );
  const open = (charger: string) => {
    s.setAsk({ charger, charge: true });
    if (router.canGoBack()) router.dismissTo("/");
    else router.replace("/");
  };
  return (
    <Page title={r.list[0].site}>
      <Group title="Which charger are you at?" note={r.list[0].area}>
        {r.list.map((c) => (
          <Press key={c.id} label={`${c.label}, ${c.kw} kilowatts, number ${c.code}`} onPress={() => open(c.id)}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m }}>
              <Dial c={c} at={44} />
              <View style={{ flex: 1 }}>
                <T s="headline">{c.label}</T>
                <T s="footnote" c={color.text2}>
                  {[c.kw && `${c.kw} kW`, c.plug && plugText(c), `No. ${c.code}`].filter(Boolean).join(" · ")}
                </T>
              </View>
              <T s="headline">{c.allowance ? "Free" : c.noPrice ? "" : rupees(c.price)}</T>
            </View>
          </Press>
        ))}
      </Group>
    </Page>
  );
}
