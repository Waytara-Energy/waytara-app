import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Car, PlugZap, ScanFace, SmartphoneNfc, Wallet, type LucideIcon } from "lucide-react-native";
import { autoText } from "@/data/autopay";
import { rupees } from "@/data/money";
import { useStore } from "@/data/store";
import { readTap, TAP_CHIPS, TAP_FIELD, TAP_RANGE, TAP_WAIT, type TapSet, type TapStart } from "@/data/tap";
import { carName } from "@/data/vehicles";
import { Field } from "@/ui/field";
import { Choice, Group, Page, Row } from "@/ui/page";
import { Badge, Chip } from "@/ui/parts";
import { say } from "@/ui/say";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";
import { unlock, useUnlockName } from "@/ui/unlock";

const HOW: [TapSet["how"], string, string][] = [
  ["amount", "An amount", "The same number of rupees each time"],
  ["units", "Units", "The same number of kWh each time"],
  ["full", "Until the car is full", "Up to the most you want to pay"],
];

/** Holding the phone to a charger: how much, and what has to happen before it starts. Kept on this phone. */
export default function TapPage() {
  const router = useRouter();
  const s = useStore();
  const t = s.tap;
  const name = useUnlockName();
  const set = (x: Partial<TapSet>) => s.setTap((y) => ({ ...y, ...x }));
  const start: [TapStart, string, string][] = [
    ["unlock", `With ${name}`, "Your phone asks, then it starts"],
    ["press", "With a press", "You see the amount and press Start"],
    ["once", "At once", `Nobody is asked. You have ${TAP_WAIT} seconds to stop it`],
  ];
  // less safe than before: only the owner of the phone can choose it
  const choose = async (x: TapStart) => {
    if (x === t.start) return;
    if (x === "once" || t.start === "unlock") {
      const r = await unlock("Change how a tap starts a charge");
      if (r === "no") return;
      if (r === "none" && x === "once") return say("Your phone has no screen lock", "Set one first. Otherwise anyone holding your phone could charge with your wallet.");
    }
    set({ start: x });
  };
  return (
    <Page title="Tap to charge">
      <View style={{ padding: space.l, gap: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <Line icon={PlugZap} text="Plug in your car." />
        <Line icon={SmartphoneNfc} text="Hold the top of your phone to the WayTara sign on the charger. An iPhone shows a message: press it." />
        <Line icon={ScanFace} text={t.start === "unlock" ? `Confirm with ${name}. Charging starts.` : t.start === "press" ? "Press Start. Charging starts." : "Charging starts by itself."} />
      </View>
      <Group>
        <Row icon={SmartphoneNfc} title="Tap to charge" sub={t.on ? "On for this phone" : "Off: a tap only opens the charger"} toggle={t.on} onToggle={(on) => set({ on })} />
      </Group>
      {t.on ? (
        <>
          <Group title="How much" note="Where a site gives you free kWh, those are used first.">
            {HOW.map(([k, title, sub]) => (
              <View key={k}>
                <Choice title={title} sub={sub} on={t.how === k} onPress={() => set({ how: k })} />
                {t.how === k ? <Amount key={k} t={t} set={set} /> : null}
              </View>
            ))}
          </Group>
          <Group title="How it starts" note={t.start === "once" ? "Anyone who holds your unlocked phone to a charger can charge with your wallet." : undefined}>
            {start.map(([k, title, sub]) => (
              <Choice key={k} title={title} sub={sub} on={t.start === k} onPress={() => void choose(k)} />
            ))}
          </Group>
          <Group title="Paid from" note="UPI apps ask for your PIN each time, so a tap pays from your wallet. With AutoPay it goes on when the wallet is empty.">
            <Row icon={Wallet} title="Wallet" sub={`AutoPay: ${autoText(s.auto).toLowerCase()}`} value={rupees(s.balance)} onPress={() => router.push("/wallet")} />
            <Row icon={Car} title="Vehicle" sub={s.car ? carName(s.car) : "Not chosen yet"} onPress={() => router.push("/vehicles")} />
          </Group>
        </>
      ) : null}
    </Page>
  );
}

/** The number that belongs to the choice: some to pick, or typed. */
function Amount({ t, set }: { t: TapSet; set: (x: Partial<TapSet>) => void }) {
  const k = TAP_FIELD[t.how];
  const [text, setText] = React.useState(String(t[k]));
  const unit = k === "units" ? "kWh" : "₹";
  const ok = readTap(k, text) !== null;
  const take = (v: string) => {
    setText(v);
    const n = readTap(k, v);
    if (n !== null) set({ [k]: n });
  };
  return (
    <View style={{ paddingHorizontal: space.l, paddingBottom: space.l, gap: space.m }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s }}>
        {TAP_CHIPS[k].map((n) => (
          <Chip key={n} title={k === "units" ? `${n} kWh` : rupees(n)} on={text === String(n)} onPress={() => take(String(n))} />
        ))}
      </View>
      <Field label={k === "units" ? "Another number of kWh" : "Another amount in rupees"} lead={unit} value={text} onChangeText={(v) => take(v.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={5} />
      {ok ? null : (
        <T s="footnote" c={color.red} accessibilityLiveRegion="polite">
          {k === "units" ? `From ${TAP_RANGE.units[0]} to ${TAP_RANGE.units[1]} kWh. ${t.units} kWh is kept until then.` : `From ${rupees(TAP_RANGE[k][0])} to ${rupees(TAP_RANGE[k][1])}. ${rupees(t[k])} is kept until then.`}
        </T>
      )}
    </View>
  );
}

const Line = ({ icon, text }: { icon: LucideIcon; text: string }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
    <Badge icon={icon} at={36} />
    <T s="subhead" style={{ flex: 1 }}>
      {text}
    </T>
  </View>
);
