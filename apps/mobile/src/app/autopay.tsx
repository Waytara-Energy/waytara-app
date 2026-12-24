import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { CircleAlert, Landmark, Plus, Wallet, Zap, type LucideIcon } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AUTO_BELOW, AUTO_TOPUPS, owedOf } from "@/data/autopay";
import { rupees } from "@/data/money";
import { dayText, PAY_NAME, useStore, type PayKey } from "@/data/store";
import { PayingStep, UpiApps } from "@/screens/pay";
import { goBack } from "@/ui/back";
import { Button } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Group, Page, Row } from "@/ui/page";
import { Badge, Chip } from "@/ui/parts";
import { done, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, margin, pad, radius, space, widest } from "@/ui/tokens";

// getters: the colours are read when drawn, so they follow the look
const surface = { borderRadius: radius.card, borderCurve: "continuous", get backgroundColor() { return color.solid; }, borderWidth: 1, get borderColor() { return color.line; } } as const;

/** UPI AutoPay for the wallet: setting it up (when, how much, UPI app, approval), how it stands, and switching it off. */
function AutoPayPage() {
  const s = useStore();
  return s.auto.status === "off" ? <SetUp /> : <Running />;
}

function SetUp() {
  const inset = useSafeAreaInsets();
  const s = useStore();
  const [below, setBelow] = React.useState(s.auto.below);
  const [topup, setTopup] = React.useState(s.auto.topup);
  const [app, setApp] = React.useState<PayKey>("gpay");
  const [waiting, setWaiting] = React.useState(false);
  const [failed, setFailed] = React.useState("");

  const ended = React.useEffectEvent((wrong: string | null) => {
    setWaiting(false);
    if (wrong === null) return haptic.good();
    if (wrong) haptic.bad();
    setFailed(wrong);
  });
  const asks = React.useEffectEvent((off: AbortSignal) => {
    void s.autoOn(below, topup, app, off).then((wrong) => {
      if (!off.aborted) ended(wrong);
    });
  });
  React.useEffect(() => {
    if (!waiting) return;
    const off = new AbortController();
    asks(off.signal);
    return () => off.abort();
  }, [waiting]);

  if (waiting)
    return (
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: color.bg, padding: margin, paddingBottom: Math.max(inset.bottom, margin) }}>
        <View style={[surface, { width: "100%", maxWidth: widest.card, alignSelf: "center" }]}>
          <PayingStep title="Waiting for your approval" text={`Approve AutoPay of up to ${rupees(topup)} in ${PAY_NAME[app]}. ₹1 is taken and given back.`} view={s.payView} onCancel={() => setWaiting(false)} />
        </View>
      </View>
    );
  return (
    <Page
      title="UPI AutoPay"
      foot={
        <Button
          title={`Set up with ${PAY_NAME[app]}`}
          onPress={() => {
            setFailed("");
            setWaiting(true);
          }}
        />
      }
    >
      {failed ? (
        <View accessibilityLiveRegion="assertive" style={{ padding: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.redFill }}>
          <T s="subhead" c={color.red}>
            {failed}
          </T>
        </View>
      ) : null}
      <View style={[surface, { padding: pad, gap: space.l }]}>
        <T s="title3">Never run out of money in your wallet</T>
        <Point icon={Wallet} text="Charging is paid from your wallet." />
        <Point icon={Zap} text={`When it drops below ${rupees(below)}, ${rupees(topup)} is added.`} />
        <Point icon={Landmark} text="Your bank tells you a day before it pays, as UPI AutoPay always does." />
      </View>
      <View>
        <Label text="When your wallet is below" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s }}>
          {AUTO_BELOW.map((v) => (
            <Chip key={v} title={rupees(v)} on={v === below} onPress={() => setBelow(v)} />
          ))}
        </View>
      </View>
      <View>
        <Label text="Add" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s }}>
          {AUTO_TOPUPS.map((v) => (
            <Chip key={v} title={rupees(v)} on={v === topup} onPress={() => setTopup(v)} />
          ))}
        </View>
        <Note text={`At most one top-up a day, never more than ${rupees(topup)}.`} />
      </View>
      <View>
        <Label text="Your UPI app" />
        <UpiApps by={app} onPick={setApp} />
        <Note text="₹1 is taken to set it up and given back. You can switch it off at any time." />
      </View>
    </Page>
  );
}

function Running() {
  const router = useRouter();
  const s = useStore();
  const { auto } = s;
  const owed = owedOf(s.balance);
  const refused = auto.status === "refused";
  const waiting = auto.status === "pending";
  const off = () => sure("Switch AutoPay off?", "Your wallet is then filled only when you add money yourself.", "Switch off", () => void done(s.autoOff()).then((ok) => ok && goBack(router, "/wallet")));
  return (
    <Page title="UPI AutoPay" foot={<Button title="Switch AutoPay off" quiet onPress={off} />}>
      <View style={[surface, { padding: pad, alignItems: "center" }]}>
        <Badge icon={refused || waiting ? CircleAlert : Landmark} at={56} bg={refused || waiting ? color.fill : color.green} ink={refused || waiting ? color.amber : color.onGreen} />
        <T s="title2" center style={{ marginTop: space.m }}>
          {refused ? "Your bank did not pay" : waiting ? "Waiting for approval" : "AutoPay is on"}
        </T>
        <T s="subhead" c={color.text2} center style={{ marginTop: space.xs }}>
          {refused
            ? "Add money to your wallet yourself. Then AutoPay works again."
            : waiting
              ? "Your choice is kept. Approving it in a UPI app opens soon; until then, add money yourself."
              : `When your wallet drops below ${rupees(auto.below)}, ${rupees(auto.topup)} is added. It has ${rupees(s.spendable)} now.`}
        </T>
        {refused || waiting || owed ? <Button title="Add money" icon={Plus} quiet={!refused} onPress={() => router.push("/money?way=add")} style={{ alignSelf: "stretch", marginTop: pad, marginHorizontal: space.l - pad }} /> : null}
      </View>
      <Group note="To change the amounts or the app, switch AutoPay off and set it up again.">
        <Row title="When below" value={rupees(auto.below)} />
        <Row title="Adds" value={rupees(auto.topup)} />
        <Row title="Approved in" value={waiting ? "Not yet" : PAY_NAME[auto.app]} />
        {auto.since ? <Row title="Since" value={dayText(auto.since)} /> : null}
      </Group>
    </Page>
  );
}

const Label = ({ text }: { text: string }) => (
  <T s="footnote" c={color.text2} accessibilityRole="header" style={{ marginLeft: space.l, marginBottom: space.s }}>
    {text}
  </T>
);

const Note = ({ text }: { text: string }) => (
  <T s="footnote" c={color.text2} style={{ marginHorizontal: space.l, marginTop: space.m }}>
    {text}
  </T>
);

const Point = ({ icon, text }: { icon: LucideIcon; text: string }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
    <Badge icon={icon} at={36} />
    <T s="subhead" style={{ flex: 1 }}>
      {text}
    </T>
  </View>
);

export default gated(AutoPayPage);
