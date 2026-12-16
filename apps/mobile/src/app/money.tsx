import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { owedOf } from "@/data/autopay";
import { rupees } from "@/data/money";
import { PAY_NAME, useStore, type PayKey } from "@/data/store";
import { PayingStep, payingText, PayStep } from "@/screens/pay";
import { Button } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { Keypad } from "@/ui/keypad";
import { Page } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, margin, radius, space } from "@/ui/tokens";

/** Adding money to the wallet (then paying for it), or taking it out. */
export default function Money() {
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const out = useLocalSearchParams<{ way?: string }>().way === "out";
  const s = useStore();
  const free = Math.max(0, Math.round((s.balance - s.held) * 100) / 100);
  const owed = owedOf(s.balance);
  const [text, setText] = React.useState(out ? String(free) : String(Math.max(500, Math.ceil(owed))));
  const [fresh, setFresh] = React.useState(true);
  const [step, setStep] = React.useState<"amount" | "pay" | "paying">("amount");
  const [by, setBy] = React.useState<PayKey>("gpay");
  const [failed, setFailed] = React.useState(false);
  const n = Number(text) || 0;

  const paid = React.useEffectEvent(() => {
    if (s.payFails) {
      s.setPayFails(false);
      setFailed(true);
      setStep("pay");
      return haptic.bad();
    }
    haptic.good();
    s.move("add", n, PAY_NAME[by]);
    router.back();
  });
  React.useEffect(() => {
    if (step !== "paying") return;
    const t = setTimeout(paid, 2500); // design only: the payment comes in by itself
    return () => clearTimeout(t);
  }, [step]);

  if (step !== "amount")
    return (
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: color.bg, padding: margin, paddingBottom: Math.max(inset.bottom, margin) }}>
        <View style={{ borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
          {step === "pay" ? (
            <PayStep
              amount={n}
              by={by}
              setBy={setBy}
              failed={failed}
              note="It is in your wallet as soon as you have paid."
              onBack={() => setStep("amount")}
              onPay={() => {
                setFailed(false);
                setStep("paying");
              }}
            />
          ) : (
            <PayingStep text={payingText(n, by)} onCancel={() => setStep("pay")} />
          )}
        </View>
      </View>
    );

  const tooMuch = out && n > free;
  return (
    <Page
      title={out ? "Take money out" : "Add money"}
      foot={
        <View style={{ gap: space.l }}>
          <Keypad
            value={text}
            fresh={fresh}
            onChange={(v) => {
              setFresh(false);
              setText(v);
            }}
          />
          {out ? (
            <Button
              title={tooMuch ? `At most ${rupees(free)}` : n >= 1 ? `Take out ${rupees(n)}` : "Enter an amount"}
              disabled={tooMuch || n < 1}
              onPress={() => {
                s.move("out", n, "Back to your bank");
                haptic.good();
                router.back();
              }}
            />
          ) : (
            <Button title={n >= 10 ? `Add ${rupees(n)}` : "At least ₹10"} disabled={n < 10} onPress={() => setStep("pay")} />
          )}
        </View>
      }
    >
      <View style={{ paddingTop: space.l }}>
        <T s="hero" center numberOfLines={1} adjustsFontSizeToFit c={text ? color.text : color.text3}>
          ₹{text || "0"}
        </T>
        <T s="subhead" center c={color.text2}>
          {out ? "Goes back to where you paid from, in a few working days" : owed ? `${rupees(owed)} of it pays what is due` : `${rupees(s.balance)} in your wallet now`}
        </T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.s, marginTop: space.xl }}>
          {(out ? [free] : [200, 500, 1000, 2000]).map((v) => (
            <Chip
              key={v}
              title={out ? "All of it" : rupees(v)}
              on={n === v}
              onPress={() => {
                setFresh(true);
                setText(String(v));
              }}
            />
          ))}
        </View>
      </View>
    </Page>
  );
}
