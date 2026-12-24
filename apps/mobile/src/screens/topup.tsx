import * as React from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { History, Wallet, X } from "lucide-react-native";
import { rupees } from "@/data/money";
import { useStore, type PayKey } from "@/data/store";
import { FIRST, PayingStep, payingText, PayStep } from "@/screens/pay";
import { Button, Circle } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { Keypad, useShort } from "@/ui/keypad";
import { Chip } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, size, space } from "@/ui/tokens";

/** Adding money to the wallet inside the bottom card, while paying for a charge: the same look as the amount step, then the
 *  usual way to pay. Done, the card goes back to paying for the charge, with the new balance. */
export function TopUpStep({ need, onDone, onClose }: { /** what is missing for the charge */ need: number; onDone: () => void; onClose: () => void }) {
  const s = useStore();
  const gap = useShort() ? space.m : space.xl;
  const [text, setText] = React.useState(String(Math.max(500, Math.ceil(need / 10) * 10)));
  const [fresh, setFresh] = React.useState(true);
  const [step, setStep] = React.useState<"amount" | "pay" | "paying">("amount");
  const [by, setBy] = React.useState<PayKey>(FIRST);
  const [failed, setFailed] = React.useState("");
  const n = Number(text) || 0;
  const ended = React.useEffectEvent((wrong: string | null) => {
    if (wrong === null) {
      haptic.good();
      return onDone();
    }
    if (wrong) haptic.bad();
    setFailed(wrong);
    setStep("pay");
  });
  const pays = React.useEffectEvent((off: AbortSignal) => {
    void s.topUp(n, by, off).then((wrong) => {
      if (!off.aborted) ended(wrong);
    });
  });
  React.useEffect(() => {
    if (step !== "paying") return;
    const off = new AbortController();
    pays(off.signal);
    return () => off.abort();
  }, [step]);

  if (step === "pay")
    return (
      <PayStep
        amount={n}
        by={by === "wallet" ? FIRST : by}
        setBy={setBy}
        failed={failed}
        test={s.walletTest}
        note="It is in your wallet as soon as you have paid."
        onBack={() => setStep("amount")}
        onPay={() => {
          setFailed("");
          setStep("paying");
        }}
      />
    );
  if (step === "paying") return <PayingStep text={payingText(n, by)} view={s.payView} onCancel={() => setStep("pay")} />;
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      {/* like the Pay card: a round wallet badge (not a button) and the title at the same size; on the right the history button and the balance in a pill */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <View accessible={false} style={{ width: size.circle, height: size.circle, borderRadius: size.circle / 2, alignItems: "center", justifyContent: "center", backgroundColor: color.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: color.line }}>
          <Wallet size={20} strokeWidth={1.75} color={color.text} />
        </View>
        <T s="title2" style={{ flex: 1 }}>
          Add money
        </T>
        <Circle icon={History} label="Wallet transactions" onPress={() => router.push("/wallet")} inCard />
        <View accessible accessibilityLabel={`${rupees(s.balance)} in your wallet now`} style={{ height: size.circle, minWidth: size.circle, paddingHorizontal: space.m, borderRadius: size.circle / 2, alignItems: "center", justifyContent: "center", backgroundColor: color.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: color.line }}>
          <T s="headline" maxFontSizeMultiplier={1.2}>
            {rupees(s.balance)}
          </T>
        </View>
      </View>
      <View style={{ marginTop: gap, marginBottom: space.m }}>
        <T s="hero" center numberOfLines={1} adjustsFontSizeToFit c={text ? color.text : color.text3}>
          ₹{text || "0"}
        </T>
        <T s="subhead" center c={color.text2}>
          {need > 0 ? `${rupees(need)} more is needed for this charge` : "Use it for any charge"}
        </T>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.s, marginBottom: gap }}>
        {[200, 500, 1000, 2000].map((v) => (
          <Chip
            key={v}
            title={rupees(v)}
            on={n === v}
            onPress={() => {
              setFresh(true);
              setText(String(v));
            }}
          />
        ))}
      </View>
      <Keypad
        value={text}
        fresh={fresh}
        onChange={(v) => {
          setFresh(false);
          setText(v);
        }}
      />
      <View style={{ flexDirection: "row", gap: space.m, marginTop: gap, marginHorizontal: space.l - pad }}>
        <Circle icon={X} label="Close" onPress={onClose} inCard at={52} />
        <Button title={n >= 10 ? `Add ${rupees(n)}` : "At least ₹10"} disabled={n < 10} onPress={() => setStep("pay")} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
