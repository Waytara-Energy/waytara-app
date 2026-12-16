import { Platform, Share, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ReceiptText, Share as ShareIcon } from "lucide-react-native";
import { broke, WHY } from "@/data/ending";
import { gstIn, minutesFor, minutesText, rupees } from "@/data/money";
import { PAY_NAME, timeText, useStore, type Charge } from "@/data/store";
import { carName } from "@/data/vehicles";
import { Button, Link } from "@/ui/buttons";
import { Logo } from "@/ui/header";
import { Empty, Page } from "@/ui/page";
import { say } from "@/ui/say";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";

const asText = (x: Charge) => `WayTara Charge receipt ${x.id}\n${x.c.site}, ${x.c.label}\n${timeText(x.end)}\n${x.kwh.toFixed(2)} kWh, ${x.by === "free" ? "free" : rupees(x.cost)}`;

export default function Receipt() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const x = useStore().charges.find((c) => c.id === id);
  if (!x)
    return (
      <Page title="Receipt">
        <Empty icon={ReceiptText} title="Receipt not found" text="Open it again from My charges." />
      </Page>
    );
  const share = () => {
    if (Platform.OS === "web") say("Share receipt", asText(x));
    else void Share.share({ message: asText(x) });
  };
  const free = x.by === "free";
  const none = x.why === "nostart";
  return (
    <Page title="Receipt" foot={<Button title="Share receipt" icon={ShareIcon} quiet onPress={share} />}>
      <View style={{ padding: pad, borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <Logo />
        <T s="hero" center style={{ marginTop: pad }}>
          {none ? "₹0" : free ? "Free" : rupees(x.cost)}
        </T>
        <T s="subhead" center c={color.text2}>
          {none ? "Charging did not start" : `${x.kwh.toFixed(2)} kWh in ${minutesText(minutesFor(x.kwh, x.c.kw))}`}
        </T>
        <Cut />
        <Line k="Site" v={x.c.site} />
        <Line k="Charger" v={`${x.c.label}, ${x.c.kw} kW`} />
        {x.car ? <Line k="Vehicle" v={carName(x.car)} /> : null}
        {none ? (
          <Line k="Tried" v={timeText(x.start)} />
        ) : (
          <>
            <Line k="Started" v={timeText(x.start)} />
            <Line k="Ended" v={timeText(x.end)} />
            {broke(x.why) ? <Line k="Stopped early" v={WHY[x.why!]} tint={color.amber} /> : null}
          </>
        )}
        <Cut />
        {free ? (
          <Line k="Paid with" v="Your free kWh" />
        ) : (
          <>
            <Line k="Price" v={`${rupees(x.c.price)}/kWh`} />
            {none ? null : <Line k="GST in it (18%)" v={rupees(gstIn(x.cost))} />}
            <Line k="Paid with" v={PAY_NAME[x.by]} />
            {x.by === "wallet" ? null : <Line k="Paid" v={rupees(x.paid)} />}
            {x.by !== "wallet" && x.back > 0 ? <Line k="Back to you" v={rupees(x.back)} tint={color.greenText} /> : null}
          </>
        )}
        <Line k="Sold by" v={x.c.site} />
        <Cut />
        <T s="footnote" center c={color.text3}>
          Receipt {x.id} · charge.waytaraenergy.com
        </T>
      </View>
      <Link title="Something wrong? Report a problem" onPress={() => router.push(`/report?charge=${x.id}`)} />
    </Page>
  );
}

const Cut = () => <View style={{ marginVertical: space.l, borderTopWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.22)" }} />;

const Line = ({ k, v, tint }: { k: string; v: string; tint?: string }) => (
  <View accessible style={{ flexDirection: "row", justifyContent: "space-between", gap: space.l, paddingVertical: 6 }}>
    <T s="subhead" c={color.text2}>
      {k}
    </T>
    <T s="subhead" c={tint} style={{ flexShrink: 1, textAlign: "right" }}>
      {v}
    </T>
  </View>
);
