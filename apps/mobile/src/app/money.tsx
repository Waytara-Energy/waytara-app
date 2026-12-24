import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { owedOf } from "@/data/autopay";
import { rupees } from "@/data/money";
import { useStore, type PayKey } from "@/data/store";
import { FIRST, PayingStep, payingText, PayStep } from "@/screens/pay";
import { goBack } from "@/ui/back";
import { Button } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Keypad } from "@/ui/keypad";
import { Page, PageRoom } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { useSave } from "@/ui/save";
import { say } from "@/ui/say";
import { T } from "@/ui/text";
import { color, margin, radius, space, widest } from "@/ui/tokens";
import { unlock } from "@/ui/unlock";

/** Adding money to the wallet (then paying for it), or taking it out. */
function Money() {
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const { way, order } = useLocalSearchParams<{ way?: string; /** paid on the bank's page: only the answer is missing */ order?: string }>();
  const out = way === "out";
  const s = useStore();
  const [busy, save] = useSave();
  const free = Math.max(0, Math.round((s.balance - s.held) * 100) / 100);
  const owed = owedOf(s.balance);
  const [text, setText] = React.useState(out ? String(free) : String(Math.max(500, Math.ceil(owed))));
  const [fresh, setFresh] = React.useState(true);
  const [step, setStep] = React.useState<"amount" | "pay" | "paying">(order ? "paying" : "amount");
  const [by, setBy] = React.useState<PayKey>(FIRST);
  const [failed, setFailed] = React.useState("");
  const n = Number(text) || 0;

  const leave = () => goBack(router, "/wallet");
  const ended = React.useEffectEvent((wrong: string | null) => {
    if (wrong === null) {
      haptic.good();
      return leave();
    }
    if (wrong) haptic.bad();
    setFailed(wrong);
    setStep(order ? "amount" : "pay");
    if (order && wrong) say("Your payment", wrong);
  });
  const pays = React.useEffectEvent((off: AbortSignal) => {
    void s.topUp(n, by, off, order).then((wrong) => {
      if (!off.aborted) ended(wrong);
    });
  });
  React.useEffect(() => {
    if (step !== "paying") return;
    const off = new AbortController();
    pays(off.signal);
    return () => off.abort();
  }, [step]);

  if (step !== "amount")
    return (
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: color.bg, padding: margin, paddingBottom: Math.max(inset.bottom, margin) }}>
        <View style={{ width: "100%", maxWidth: widest.card, alignSelf: "center", borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
          {step === "pay" ? (
            <PayStep
              amount={n}
              by={by}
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
          ) : (
            <PayingStep text={order ? "Your bank tells us in a moment if it worked." : payingText(n, by)} view={s.payView} onCancel={() => setStep(order ? "amount" : "pay")} />
          )}
        </View>
      </View>
    );

  const tooMuch = out && n > free;
  return (
    <Page
      title={out ? "Take money out" : "Add money"}
      plain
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
              disabled={tooMuch || n < 1 || busy}
              onPress={() =>
                void (async () => {
                  // money leaves the wallet only for the owner of the phone: fingerprint, face or the phone's PIN, like UPI apps
                  const me = await unlock(`Take ${rupees(n)} out of your wallet`);
                  if (me === "none") return say("Your phone has no screen lock", "To take money out, set a fingerprint, face or PIN in your phone's settings first.");
                  if (me === "no") return;
                  await save(
                    () => s.takeOut(n),
                    () => {
                      haptic.good();
                      leave();
                    },
                  );
                })()
              }
            />
          ) : (
            <Button title={n >= 10 ? `Add ${rupees(n)}` : "At least ₹10"} disabled={n < 10} onPress={() => setStep("pay")} />
          )}
        </View>
      }
    >
      <Middle>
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
      </Middle>
    </Page>
  );
}

/** The amount and the quick amounts, in the middle of the room between the header and the keypad. */
function Middle({ children }: { children: React.ReactNode }) {
  const room = React.useContext(PageRoom);
  return <View style={{ flex: 1, justifyContent: "center", paddingTop: room.top, paddingBottom: room.bottom, paddingHorizontal: margin }}>{children}</View>;
}

export default gated(Money);
