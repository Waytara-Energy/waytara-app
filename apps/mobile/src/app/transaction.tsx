import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Headset, ReceiptText } from "lucide-react-native";
import { rupees } from "@/data/money";
import { useStore } from "@/data/store";
import { gated } from "@/ui/gate";
import { Empty, Group, Page, Row } from "@/ui/page";
import { Badge } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";
import { KIND } from "./wallet";

const STATUS = { paid: ["Successful", "greenText"], pending: ["Pending", "amber"], failed: ["Failed", "red"] } as const;

/** One line of the wallet, like a payment app shows it: the amount, whether it went through, and the numbers support asks for. */
function Transaction() {
  const router = useRouter();
  const s = useStore();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const e = s.entries.find((x) => x.id === id);
  if (!e) return <Page title="Transaction"><Empty icon={ReceiptText} title="Not found" text="This transaction is no longer in your wallet list." /></Page>;
  const k = KIND[e.kind];
  const [word, tint] = STATUS[e.status ?? "paid"];
  const when = new Date(e.at);
  const ref = `WT${String(e.id).padStart(8, "0")}`;
  const charge = e.session ? s.charges.find((c) => c.id === e.session) : undefined;
  const line = (key: string, value: string) => (
    <View key={key} accessible style={{ flexDirection: "row", justifyContent: "space-between", gap: space.l, paddingVertical: space.m, borderTopWidth: 0.5, borderTopColor: color.line }}>
      <T s="subhead" c={color.text2}>
        {key}
      </T>
      <T s="subhead" selectable style={{ flexShrink: 1, textAlign: "right", fontVariant: ["tabular-nums"] }}>
        {value}
      </T>
    </View>
  );
  return (
    <Page title="Transaction">
      <View style={{ alignItems: "center", gap: space.s, padding: pad, borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <Badge icon={k.icon} at={56} />
        <T s="subhead" c={color.text2}>
          {k.title}
        </T>
        <T s="hero" numberOfLines={1} adjustsFontSizeToFit c={e.amount > 0 ? color.greenText : color.text}>
          {`${e.amount > 0 ? "+" : ""}${rupees(e.amount)}`}
        </T>
        <View style={{ paddingHorizontal: space.m, paddingVertical: 4, borderRadius: 999, backgroundColor: tint === "greenText" ? color.greenFill : tint === "amber" ? color.amberFill : color.redFill }}>
          <T s="footnote" c={color[tint]} style={{ fontFamily: "Poppins_600SemiBold" }}>
            {word}
            {e.test ? " · Test money" : ""}
          </T>
        </View>
      </View>
      <View style={{ paddingHorizontal: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <View style={{ marginTop: -0.5 }} />
        {line("Date", when.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }))}
        {line("Time", when.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }))}
        {e.site ? line("Site", e.site) : e.text ? line("Details", e.text) : null}
        {e.method ? line(e.amount > 0 ? "Paid with" : "Paid from", e.method) : null}
        {line("Transaction ID", ref)}
        {e.order ? line("Payment order ID", e.order) : null}
        {e.utr ? line("Bank reference (UTR)", e.utr) : null}
      </View>
      <T s="footnote" c={color.text3} style={{ marginHorizontal: space.l }}>
        Press and hold a number to copy it. Give the Transaction ID to support if something is wrong.
      </T>
      <Group>
        {charge ? <Row icon={ReceiptText} title="View receipt" sub={charge.c.site} onPress={() => router.push(`/receipt/${charge.id}`)} /> : null}
        <Row icon={Headset} title="Help with this transaction" sub="Chat with WayTara support" onPress={() => router.push(`/report?topic=${e.kind === "refund" || e.kind === "out" ? "refund" : "amount"}&note=${encodeURIComponent(`About transaction ${ref}: `)}`)} />
      </Group>
    </Page>
  );
}

export default gated(Transaction);
