import { View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowDownLeft, ArrowUpRight, Landmark, Plus, RotateCcw, Wallet as WalletIcon, Zap } from "lucide-react-native";
import { autoText, owedOf } from "@/data/autopay";
import { kwhFor } from "@/data/chargers";
import { rupees } from "@/data/money";
import { timeText, useStore } from "@/data/store";
import { Button } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { Empty, Group, Page, Row } from "@/ui/page";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";

/** What each line in the wallet is: money in, a charge, money out, a refund from a charge, an AutoPay top-up. */
export const KIND = { add: { icon: ArrowDownLeft, title: "Money in" }, charge: { icon: Zap, title: "Charge" }, out: { icon: ArrowUpRight, title: "Money out" }, auto: { icon: Landmark, title: "AutoPay top-up" }, refund: { icon: RotateCcw, title: "Refund" } } as const;

function Wallet() {
  const router = useRouter();
  const s = useStore();
  const last = s.charges.find((x) => x.by !== "free");
  const held = s.held;
  const owed = owedOf(s.balance);
  const refused = s.auto.status === "refused";
  return (
    <Page title="Wallet">
      <View style={{ padding: pad, borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <T s="subhead" c={color.text2} center>
          Your balance
        </T>
        <T s="hero" center numberOfLines={1} adjustsFontSizeToFit>
          {rupees(s.balance)}
        </T>
        <T s="subhead" c={refused ? color.amber : color.text2} center>
          {owed ? (refused ? "Your bank did not pay. Add money to use your wallet again." : "Your bank usually pays this tomorrow") : held ? `Available ${rupees(Math.round((s.balance - held) * 100) / 100)} · Set aside ${rupees(held)}` : last ? `≈ ${kwhFor(s.balance, last.c.price)} kWh at ${rupees(last.c.price)}/kWh` : "For every WayTara charger"}
        </T>
        <View style={{ flexDirection: "row", gap: space.m, marginTop: pad, marginHorizontal: space.l - pad }}>
          <Button title="Add money" icon={Plus} onPress={() => router.push("/money?way=add")} style={{ flex: 1 }} />
          <Button title="Take out" quiet disabled={s.balance - held <= 0} onPress={() => router.push("/money?way=out")} style={{ flex: 1 }} />
        </View>
      </View>

      {s.walletTest ? (
        <T s="footnote" c={color.amber} center>
          Test money: the wallet is not open for real payments yet.
        </T>
      ) : null}

      <Group>
        <Row icon={Landmark} title="UPI AutoPay" sub={autoText(s.auto)} onPress={() => router.push("/autopay")} />
      </Group>

      {s.entries.length ? (
        <Group title="Transactions">
          {s.entries.map((e) => (
            <Row key={e.id} icon={KIND[e.kind].icon} title={KIND[e.kind].title} sub={`${e.kind === "charge" || e.kind === "refund" ? (e.site ?? e.text) : e.text} · ${timeText(e.at)}`} value={`${e.amount > 0 ? "+" : ""}${rupees(e.amount)}`} valueTint={e.status === "failed" ? color.red : e.amount > 0 ? color.greenText : color.text} onPress={() => router.push(`/transaction?id=${encodeURIComponent(e.id)}`)} />
          ))}
        </Group>
      ) : (
        <Empty icon={WalletIcon} title="Nothing here yet" text="Money you add and what your charges cost is listed here." />
      )}
    </Page>
  );
}

export default gated(Wallet);
