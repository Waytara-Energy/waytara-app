import { View } from "react-native";
import { useRouter } from "expo-router";
import { ReceiptText, Zap } from "lucide-react-native";
import { broke } from "@/data/ending";
import { kwhText, rupees } from "@/data/money";
import { monthText, timeText, useStore, type Charge } from "@/data/store";
import { gated } from "@/ui/gate";
import { Empty, Group, Page, Row } from "@/ui/page";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

const sum = (x: Charge[], f: (c: Charge) => number) => x.reduce((s, c) => s + f(c), 0);

function History() {
  const router = useRouter();
  const { charges } = useStore();
  const months: [string, Charge[]][] = [];
  for (const c of charges) {
    const m = monthText(c.end);
    const at = months.find((x) => x[0] === m);
    if (at) at[1].push(c);
    else months.push([m, [c]]);
  }
  return (
    <Page title="My charges">
      {charges.length ? (
        <View style={{ flexDirection: "row", paddingVertical: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
          {[
            [String(charges.filter((c) => c.why !== "nostart").length), "Charges"],
            [kwhText(sum(charges, (c) => c.kwh)), "Charged"],
            [rupees(Math.round(sum(charges, (c) => c.cost) * 100) / 100), "Paid"],
          ].map(([v, t], i) => (
            <View key={t} accessible style={{ flex: 1, alignItems: "center", paddingHorizontal: space.xs, borderLeftWidth: i ? 1 : 0, borderLeftColor: color.line }}>
              <T s="headline" numberOfLines={1} adjustsFontSizeToFit>
                {v}
              </T>
              <T s="footnote" c={color.text2}>
                {t}
              </T>
            </View>
          ))}
        </View>
      ) : (
        <Empty icon={ReceiptText} title="No charges yet" text="Your charges show up here with what they cost and the receipt." />
      )}
      {months.map(([m, list]) => (
        <Group key={m} title={m}>
          {list.map((c) => (
            <Row key={c.id} icon={Zap} title={c.c.site} sub={c.why === "nostart" ? `${timeText(c.end)} · Did not start, ${rupees(c.back)} went back` : `${timeText(c.end)} · ${kwhText(c.kwh)}${broke(c.why) ? ", stopped early" : ""}`} value={c.by === "free" ? "Free" : c.test ? "Test" : rupees(c.cost)} valueTint={color.text} onPress={() => router.push(`/receipt/${c.id}`)} />
          ))}
        </Group>
      ))}
    </Page>
  );
}

export default gated(History);
