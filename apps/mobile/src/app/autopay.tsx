import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { CircleAlert, Landmark, Plus, Wallet, Zap, type LucideIcon } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AUTO_LIMITS, AUTO_OFF, owedOf } from "@/data/autopay";
import { rupees } from "@/data/money";
import { dayText, PAY_NAME, useStore, type PayKey } from "@/data/store";
import { PayingStep, UpiApps } from "@/screens/pay";
import { Button } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { Group, Page, Row } from "@/ui/page";
import { Badge, Chip } from "@/ui/parts";
import { say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, margin, pad, radius, space } from "@/ui/tokens";

const surface = { borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line } as const;

/** UPI AutoPay: setting it up (limit, UPI app, approval), what is due, and switching it off. */
export default function AutoPayPage() {
  const s = useStore();
  return s.auto.status === "off" ? <SetUp /> : <Running />;
}

function SetUp() {
  const inset = useSafeAreaInsets();
  const s = useStore();
  const [limit, setLimit] = React.useState(500);
  const [app, setApp] = React.useState<PayKey>("gpay");
  const [waiting, setWaiting] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  // design only: the approval comes in by itself
  const approved = React.useEffectEvent(() => {
    setWaiting(false);
    if (s.payFails) {
      s.setPayFails(false);
      setFailed(true);
      return haptic.bad();
    }
    haptic.good();
    s.setAuto({ status: "on", limit, app, since: Date.now() });
  });
  React.useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(approved, 2500);
    return () => clearTimeout(t);
  }, [waiting]);

  if (waiting)
    return (
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: color.bg, padding: margin, paddingBottom: Math.max(inset.bottom, margin) }}>
        <View style={surface}>
          <PayingStep title="Waiting for your approval" text={`Approve AutoPay up to ${rupees(limit)} in ${PAY_NAME[app]}. ₹1 is taken and given back.`} onCancel={() => setWaiting(false)} />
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
            setFailed(false);
            setWaiting(true);
          }}
        />
      }
    >
      {failed ? (
        <View accessibilityLiveRegion="assertive" style={{ padding: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(252,165,165,0.12)" }}>
          <T s="subhead" c={color.red}>
            AutoPay was not approved, so it is still off. Try again or choose another app.
          </T>
        </View>
      ) : null}
      <View style={[surface, { padding: pad, gap: space.l }]}>
        <T s="title3">Keep charging when your wallet is empty</T>
        <Point icon={Wallet} text="Your wallet pays first." />
        <Point icon={Zap} text="When it is empty, you charge on up to your limit." />
        <Point icon={Landmark} text="Your bank pays the rest, usually the next day." />
      </View>
      <View>
        <Label text="Your limit" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s }}>
          {AUTO_LIMITS.map((v) => (
            <Chip key={v} title={rupees(v)} on={v === limit} onPress={() => setLimit(v)} />
          ))}
        </View>
        <Note text={`Never more than ${rupees(limit)} is due at the same time.`} />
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
  const off = () => {
    if (s.live) return say("Your car is charging", "You can switch AutoPay off when the charge is finished.");
    if (owed) return say(`${rupees(owed)} is still due`, "Add it to your wallet first. Then you can switch AutoPay off.");
    sure("Switch AutoPay off?", "You can then charge only with the money in your wallet, or pay each time.", "Switch off", () => {
      s.setAuto(AUTO_OFF);
      router.back();
    });
  };
  return (
    <Page title="UPI AutoPay" foot={<Button title="Switch AutoPay off" quiet onPress={off} />}>
      <View style={[surface, { padding: pad, alignItems: "center" }]}>
        <Badge icon={refused ? CircleAlert : Landmark} at={56} bg={refused ? color.fill : color.green} ink={refused ? color.amber : color.text} />
        <T s="title2" center style={{ marginTop: space.m }}>
          {refused ? "Your bank did not pay" : "AutoPay is on"}
        </T>
        <T s="subhead" c={color.text2} center style={{ marginTop: space.xs }}>
          {refused
            ? `Add ${rupees(owed)} to your wallet. Then AutoPay works again.`
            : owed
              ? `${rupees(owed)} is due. Your bank usually pays it tomorrow.`
              : `You can charge for ${rupees(s.spendable)} now: ${rupees(s.balance)} from your wallet and up to ${rupees(auto.limit)} by AutoPay.`}
        </T>
        {owed ? <Button title={refused ? "Add money" : "Pay it now"} icon={Plus} quiet={!refused} onPress={() => router.push("/money?way=add")} style={{ alignSelf: "stretch", marginTop: pad, marginHorizontal: space.l - pad }} /> : null}
      </View>
      <Group note="To change the limit or the app, switch AutoPay off and set it up again.">
        <Row title="Limit" value={rupees(auto.limit)} />
        <Row title="Due now" value={rupees(owed)} />
        <Row title="Approved in" value={PAY_NAME[auto.app]} />
        <Row title="Since" value={dayText(auto.since)} />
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
