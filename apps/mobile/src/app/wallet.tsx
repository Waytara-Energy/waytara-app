import { View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowDownLeft, ArrowUpRight, Landmark, Plus, Wallet as WalletIcon, Zap } from "lucide-react-native";
import { kwhFor } from "@/data/chargers";
import { rupees } from "@/data/money";
import { timeText, useStore } from "@/data/store";
import { Button } from "@/ui/buttons";
import { Empty, Group, Page, Row } from "@/ui/page";
import { later } from "@/ui/say";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";

const KIND = { add: { icon: ArrowDownLeft, title: "Added" }, charge: { icon: Zap, title: "Charge" }, out: { icon: ArrowUpRight, title: "Taken out" } } as const;

export default function Wallet() {
  const router = useRouter();
  const s = useStore();
  const last = s.charges.find((x) => x.by !== "free");
  const held = s.held;
  return (
    <Page title="Wallet">
      <View style={{ padding: pad, borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <T s="subhead" c={color.text2} center>
          Your balance
        </T>
        <T s="hero" center numberOfLines={1} adjustsFontSizeToFit>
          {rupees(s.balance)}
        </T>
        <T s="subhead" c={color.text2} center>
          {held ? `${rupees(held)} set aside for your charge` : last ? `≈ ${kwhFor(s.balance, last.c.price)} kWh at ${rupees(last.c.price)}/kWh` : "For every WayTara charger"}
        </T>
        <View style={{ flexDirection: "row", gap: space.m, marginTop: pad, marginHorizontal: space.l - pad }}>
          <Button title="Take out" quiet disabled={s.balance - held <= 0} onPress={() => router.push("/money?way=out")} style={{ flex: 1 }} />
          <Button title="Add money" icon={Plus} onPress={() => router.push("/money?way=add")} style={{ flex: 1 }} />
        </View>
      </View>

      <Group note="₹1 is taken to set it up and given back. You can switch it off at any time.">
        <Row
          icon={Landmark}
          title="Pay as you go"
          sub="Your bank pays by UPI AutoPay when the wallet is empty"
          toggle={s.payLater}
          onToggle={(on) => {
            if (on) later("Setting up UPI AutoPay");
            s.setPayLater(false);
          }}
        />
      </Group>

      {s.entries.length ? (
        <Group title="Transactions">
          {s.entries.map((e) => (
            <Row key={e.id} icon={KIND[e.kind].icon} title={e.kind === "charge" ? e.text : KIND[e.kind].title} sub={`${e.kind === "charge" ? "" : `${e.text} · `}${timeText(e.at)}`} value={`${e.amount > 0 ? "+" : ""}${rupees(e.amount)}`} valueTint={e.amount > 0 ? color.greenText : color.text} />
          ))}
        </Group>
      ) : (
        <Empty icon={WalletIcon} title="Nothing here yet" text="Money you add and what your charges cost is listed here." />
      )}
    </Page>
  );
}
