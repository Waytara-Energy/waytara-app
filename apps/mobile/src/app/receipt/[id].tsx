import * as React from "react";
import { Image, Platform, Text, View, type TextStyle } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { printToFileAsync } from "expo-print";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { captureRef } from "react-native-view-shot";
import { Headset, ReceiptText, Share as ShareIcon } from "lucide-react-native";
import { broke, WHY } from "@/data/ending";
import { LIVE } from "@/data/live/on";
import { gstIn, minutesFor, minutesText, rupees, taxOf } from "@/data/money";
import { PAY_NAME, useStore, type Charge } from "@/data/store";
import { carName } from "@/data/vehicles";
import { Button, Circle } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Empty, Page } from "@/ui/page";
import { choose, say } from "@/ui/say";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

const INK = "#16201B";
const PAPER = "#FCFCF8";
/** the app's own letters, with figures that are all as wide so the amounts line up */
const MONO: TextStyle = { fontFamily: "Poppins_400Regular", fontVariant: ["tabular-nums"], color: INK, fontSize: 12, lineHeight: 18 };
const BOLD: TextStyle = { fontFamily: "Poppins_600SemiBold" };
/** the paper comes out line by line */
const LINES = 20;
const LINE_MS = 110;

function Receipt() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const x = useStore().charges.find((c) => c.id === id);
  const paper = React.useRef<React.ComponentRef<typeof View>>(null);
  const [high, setHigh] = React.useState(0);
  const [printed, setPrinted] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const still = useReducedMotion();
  const out = useSharedValue(0);

  React.useEffect(() => {
    if (!high) return;
    if (still) {
      out.value = 1;
      setPrinted(true);
      return;
    }
    out.value = withSequence(...Array.from({ length: LINES }, (_, i) => withDelay(i ? 30 : 350, withTiming((i + 1) / LINES, { duration: LINE_MS - 30, easing: Easing.out(Easing.quad) }))));
    let n = 0;
    const tick = setInterval(() => {
      if (++n <= LINES) haptic.pick();
      else {
        clearInterval(tick);
        haptic.good();
        setPrinted(true);
      }
    }, LINE_MS);
    return () => clearInterval(tick);
  }, [high, still, out]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: (out.value - 1) * (high || 2000) }] }));

  if (!x)
    return (
      <Page title="Receipt">
        <Empty icon={ReceiptText} title="Receipt not found" text="Open it again from My charges." />
      </Page>
    );

  /** The whole receipt as a picture or a PDF, through the phone's own share sheet (which can also save it to the phone). */
  const share = async (as: "png" | "pdf") => {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await isAvailableAsync())) return say("Sharing is not possible here", "This device has no app to share with.");
      const name = `WayTara-receipt-${x.id}`;
      if (as === "png") {
        const uri = await captureRef(paper, { format: "png", quality: 1, result: "tmpfile", fileName: name });
        await shareAsync(uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: "Share receipt" });
      } else {
        const png = await captureRef(paper, { format: "png", quality: 1, result: "base64" });
        const { uri } = await printToFileAsync({ html: `<html><body style="margin:0;display:flex;justify-content:center;background:#fff"><img src="data:image/png;base64,${png}" style="width:360px;margin:24px auto"/></body></html>` });
        await shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Share receipt" });
      }
    } catch {
      say("The receipt was not made", "Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const ask = () =>
    Platform.OS === "web"
      ? window.print()
      : choose("Share the receipt as", [
          { text: "Picture", run: () => void share("png") },
          { text: "PDF", run: () => void share("pdf") },
        ]);
  return (
    <Page
      title="Receipt"
      right={<Circle icon={Headset} label="Support for this charge" onPress={() => router.push(`/report?charge=${x.id}`)} />}
      foot={<Button title={printed ? (busy ? "Making the receipt" : "Share") : "Printing your receipt"} icon={ShareIcon} disabled={!printed || busy} onPress={ask} />}
    >
      <View>
        <Machine on={!printed} />
        <View style={{ marginTop: -16, marginHorizontal: 22, overflow: "hidden" }}>
          <Animated.View style={[{ opacity: high ? 1 : 0 }, slide]} onLayout={(e) => setHigh(Math.ceil(e.nativeEvent.layout.height))}>
            <View ref={paper} collapsable={false} style={{ backgroundColor: PAPER }}>
              <Bill x={x} />
            </View>
          </Animated.View>
        </View>
      </View>
    </Page>
  );
}

/** The printer: a dark box with a light that blinks while it prints, and the slot the paper comes out of. */
function Machine({ on }: { on: boolean }) {
  const a = useSharedValue(1);
  const still = useReducedMotion();
  React.useEffect(() => {
    a.value = on && !still ? withRepeat(withTiming(0.25, { duration: 220 }), -1, true) : withTiming(1);
  }, [a, on, still]);
  const light = useAnimatedStyle(() => ({ opacity: a.value }));
  return (
    <View accessible accessibilityLabel={on ? "Printing your receipt" : "Your receipt is ready"} style={{ zIndex: 2, borderRadius: 26, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", boxShadow: "0px 14px 24px rgba(0,0,0,0.55)" }}>
      <LinearGradient colors={["#36433C", "#1B2420", "#0E1411"]} locations={[0, 0.45, 1]} style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.1} style={{ fontFamily: "Poppins_600SemiBold" }}>
            {on ? "Printing" : "Ready"}
          </T>
          <Animated.View style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: on ? color.amber : color.greenText }, light]} />
        </View>
        {/* the slot */}
        <View style={{ height: 12, marginTop: 14, borderRadius: 6, backgroundColor: "#000000", borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.28)" }} />
      </LinearGradient>
    </View>
  );
}

/** a bill needs the year */
const WHEN = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

const P = ({ t, center, bold, big }: { t: string; center?: boolean; bold?: boolean; big?: boolean }) => (
  <Text maxFontSizeMultiplier={1.1} style={[MONO, center && { textAlign: "center" }, bold && BOLD, big && { fontSize: 20, lineHeight: 28 }]}>
    {t}
  </Text>
);
const Row = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => (
  <View accessible style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
    <P t={k} bold={bold} />
    <Text maxFontSizeMultiplier={1.1} style={[MONO, { flexShrink: 1, textAlign: "right" }, bold && BOLD]}>
      {v}
    </Text>
  </View>
);
const Cut = () => <View style={{ marginVertical: 10, borderTopWidth: 1, borderStyle: "dashed", borderColor: "rgba(22,32,27,0.45)" }} />;

/** The paper with everything on it. This is what is shared, so it has to say all by itself. */
function Bill({ x }: { x: Charge }) {
  const free = x.by === "free";
  const none = x.why === "nostart";
  // not given: 18 %. null: the seller charges none. The total is what was paid; the energy before tax and the GST in it, split CGST and SGST
  const gst = x.gst === undefined ? { pct: 18, amount: gstIn(x.cost) } : x.gst;
  const tax = taxOf(x.cost, gst ? gst.pct : 0);
  const base = gst ? Math.round((x.cost - gst.amount) * 100) / 100 : x.cost;
  // the kWh paid for: what the amount bought at the price. The charger can stop a little after it; those kWh are not billed
  const billed = !free && x.c.price > 0 ? Math.round((base / x.c.price) * 100) / 100 : x.kwh;
  const extra = Math.round((x.kwh - billed) * 100) / 100 >= 0.01 ? Math.round((x.kwh - billed) * 100) / 100 : 0;
  const no = x.no ?? x.id;
  const toWallet = ["wallet", "family"].includes(x.by);
  const [w, setW] = React.useState(0);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={{ paddingHorizontal: 20, paddingTop: 34, paddingBottom: 14 }}>
        {/* eslint-disable-next-line @typescript-eslint/no-require-imports */}
        <Image source={require("../../../assets/logo.png")} tintColor={INK} resizeMode="contain" accessibilityLabel="WayTara Energy" style={{ width: 152, height: 32, alignSelf: "center", marginBottom: 14 }} />
        {/* the station on the left, who sold the charging on the right */}
        <View style={{ flexDirection: "row", gap: 16 }}>
          <View accessible style={{ flex: 1 }}>
            <Small t="Station" />
            <P t={x.c.site} bold />
            <P t={x.c.label} />
            {x.c.area ? <P t={x.c.area} /> : null}
          </View>
          <View accessible style={{ flex: 1, alignItems: "flex-end" }}>
            <Small t="Sold by" right />
            <Text maxFontSizeMultiplier={1.1} style={[MONO, BOLD, { textAlign: "right" }]}>
              {x.seller ?? x.c.site}
            </Text>
          </View>
        </View>
        <Cut />
        <Row k="Receipt no." v={no} />
        <Row k="Paid with" v={free ? "Free allowance" : PAY_NAME[x.by]} />
        <Row k={none ? "Tried" : "Started"} v={WHEN.format(x.start)} />
        {none ? null : <Row k="Ended" v={WHEN.format(x.end)} />}
        {x.car ? <Row k="Vehicle" v={carName(x.car)} /> : null}
        <Row k="Charger" v={[x.c.current, x.c.kw && `${x.c.kw} kW`].filter(Boolean).join(" ") || x.c.label} />
        {broke(x.why) && !none ? <Row k="Stopped early" v={WHY[x.why!]} /> : null}
        {/* a wallet charge takes only what was used, so nothing to show; an older UPI charge: what was paid, and what came back */}
        {free || !x.paid || !(x.back > 0) ? null : <Row k="Paid" v={rupees(x.paid)} />}
        {x.back > 0 ? <Row k={toWallet ? "Back to your wallet" : "Refunded"} v={rupees(x.back)} bold /> : null}
        <Cut />
        {none ? (
          <P t="Charging did not start" />
        ) : (
          <>
            <Row k="Energy" v={`${x.kwh.toFixed(2)} kWh`} />
            {extra ? <Row k="Billed" v={`${billed.toFixed(2)} kWh`} /> : null}
            <Row k="Time" v={minutesText(LIVE ? Math.max(1, Math.round((x.end - x.start) / 60_000)) : minutesFor(x.kwh, x.c.kw))} />
            <Row k="Price" v={free ? "Your free kWh" : `${rupees(x.c.price)}/kWh`} />
            {free || !gst ? null : (
              <>
                <Row k="Energy charge" v={rupees(base)} />
                <Row k={`CGST ${tax.half}%`} v={rupees(Math.round((gst.amount / 2) * 100) / 100)} />
                <Row k={`SGST ${tax.half}%`} v={rupees(Math.round((gst.amount - Math.round((gst.amount / 2) * 100) / 100) * 100) / 100)} />
              </>
            )}
          </>
        )}
        <Cut />
        <View accessible style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <P t="TOTAL" bold big />
          <P t={none ? "₹0" : free ? "Free" : rupees(x.cost)} bold big />
        </View>
        {x.test ? <P t="TEST, NO MONEY WAS TAKEN" center bold /> : null}
        <View style={{ marginTop: space.l }}>
          <P t="Thank you for charging" center bold />
          <P t="waytaraenergy.com" center />
        </View>
        <Cut />
        <Text maxFontSizeMultiplier={1.1} style={[MONO, { fontSize: 10.5, lineHeight: 15, textAlign: "center", opacity: 0.8 }]}>
          {extra ? `${extra.toFixed(2)} kWh more went into your car after your amount was used, because the charger takes a moment to stop. It is not charged. ` : ""}
          {toWallet ? "Only what you charged is taken from your wallet." : "Any amount not used goes back to your WayTara wallet by itself. If you do not see it within a day, check your wallet or contact support in the app."}
        </Text>
      </View>
      {w ? <Torn w={w} /> : null}
    </View>
  );
}

/** a small grey heading over a block of the receipt */
const Small = ({ t, right }: { t: string; right?: boolean }) => (
  <Text maxFontSizeMultiplier={1.1} style={[MONO, { fontSize: 10, lineHeight: 14, letterSpacing: 0.6, opacity: 0.6, textTransform: "uppercase" }, right && { textAlign: "right" }]}>
    {t}
  </Text>
);

/** Where the paper was torn off: teeth in the colour of the page. */
function Torn({ w }: { w: number }) {
  const n = Math.round(w / 12);
  const step = w / n;
  return (
    <Svg width={w} height={8}>
      <Path d={`M0 8${Array.from({ length: n }, (_, i) => `L${(i + 0.5) * step} 0L${(i + 1) * step} 8`).join("")}Z`} fill={color.bg} />
    </Svg>
  );
}

export default gated(Receipt);
