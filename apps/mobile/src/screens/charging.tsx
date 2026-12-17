import * as React from "react";
import { TextInput, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle as Ring, Defs, LinearGradient, Stop } from "react-native-svg";
import { Car, Check, CircleAlert, ReceiptText, Star } from "lucide-react-native";
import { Button, Link, Press } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { useShort } from "@/ui/keypad";
import { Badge } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, size, space, type } from "@/ui/tokens";
import { broke, WHY_TEXT } from "@/data/ending";
import { billOf, kwhText, minutesFor, minutesText, rupees } from "@/data/money";
import { kmFor } from "@/data/vehicles";
import { PAY_NAME, type Charge, type Live } from "@/data/store";
import { Top } from "./amount";

/** A charge that is running: the kWh in a ring that fills up, what it costs so far, and stopping it. */
export function ChargingStep({ live, onStop }: { live: Live; onStop: () => void }) {
  const [sure, setSure] = React.useState(false);
  const short = useShort();
  const { cost, back } = billOf(live.paid, live.kwh, live.c.price);
  const left = minutesFor(live.target - live.kwh, live.c.kw);
  const at = short ? 176 : 208;
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <Top c={live.c}>
        <Pulse lost={live.lost} />
      </Top>
      <View accessible accessibilityLabel={`${live.kwh.toFixed(1)} of ${kwhText(live.target)}`} style={{ width: at, height: at, alignSelf: "center", alignItems: "center", justifyContent: "center", marginTop: short ? space.m : space.l, marginBottom: short ? space.m : space.l }}>
        <Progress at={at} share={live.kwh / live.target} />
        <T s="hero" maxFontSizeMultiplier={1} style={{ fontSize: 56, lineHeight: 64, fontVariant: ["tabular-nums"] }}>
          {live.kwh.toFixed(1)}
        </T>
        <T s="subhead" c={color.text2} maxFontSizeMultiplier={1.2}>
          of {kwhText(live.target)}
        </T>
      </View>
      <Range km={kmFor(live.kwh, live.car)} of={kmFor(live.target, live.car)} />
      <View style={{ flexDirection: "row" }}>
        <Stat label="Time left" value={minutesText(left)} />
        <Stat label="Power" value={`${live.c.kw} kW`} line />
        <Stat label="So far" value={live.by === "free" ? "Free" : rupees(cost)} line />
      </View>
      <T s="footnote" c={color.text2} center style={{ marginTop: space.l, minHeight: 36 }}>
        {live.lost ? "The charger has lost its connection. Your car charges on, and the numbers catch up. To stop now, unlock your car and take the plug out." : !sure ? "You can leave the app. We tell you when it is done." : live.by === "free" ? "Only what you have charged counts towards your free kWh." : live.by === "wallet" ? `Only ${rupees(cost)} is taken from your wallet.` : `${rupees(back)} goes back to where you paid from.`}
      </T>
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.m, marginHorizontal: space.l - pad }}>
        {sure && !live.lost ? (
          <>
            <Button title="Keep charging" quiet onPress={() => setSure(false)} style={{ flex: 1 }} />
            <Button title="Stop now" danger onPress={onStop} style={{ flex: 1 }} />
          </>
        ) : (
          <Button title="Stop charging" quiet disabled={live.lost} onPress={() => setSure(true)} style={{ flex: 1 }} />
        )}
      </View>
    </View>
  );
}

/** How much further the car goes with what is in it now, worked out from the battery and the range of this car. */
function Range({ km, of }: { km: number; of: number }) {
  return (
    <View accessible accessibilityLabel={`About ${km} of ${of} kilometres of range added`} style={{ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: space.s, height: 40, paddingHorizontal: space.l, marginBottom: space.l, borderRadius: 20, backgroundColor: "rgba(74,222,128,0.14)" }}>
      <Car size={18} color={color.greenText} />
      <T s="subhead" c={color.greenText} maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold", fontVariant: ["tabular-nums"] }}>
        +{km} km
      </T>
      <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>
        range added, {of} km in all
      </T>
    </View>
  );
}

function Stat({ label, value, line }: { label: string; value: string; line?: boolean }) {
  return (
    <View accessible style={{ flex: 1, alignItems: "center", paddingHorizontal: space.xs, borderLeftWidth: line ? 1 : 0, borderLeftColor: color.line }}>
      <T s="headline" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </T>
      <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.3}>
        {label}
      </T>
    </View>
  );
}

function Pulse({ lost }: { lost?: boolean }) {
  const a = useSharedValue(1);
  const still = useReducedMotion();
  React.useEffect(() => {
    if (!still && !lost) a.value = withRepeat(withTiming(0.25, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
    else a.value = 1;
  }, [a, still, lost]);
  const dot = useAnimatedStyle(() => ({ opacity: a.value }));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: lost ? color.amber : color.greenText }, dot]} />
      <T s="footnote" c={lost ? color.amber : color.greenText}>
        {lost ? "No connection" : "Charging"}
      </T>
    </View>
  );
}

export function Progress({ at, share, warn }: { at: number; share: number; warn?: boolean }) {
  const w = 14;
  const r = (at - w) / 2;
  const round = 2 * Math.PI * r;
  return (
    <View style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
      <Svg width={at} height={at}>
        <Defs>
          <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#4ADE80" />
            <Stop offset="1" stopColor="#0F9A55" />
          </LinearGradient>
        </Defs>
        <Ring cx={at / 2} cy={at / 2} r={r} stroke="#FFFFFF" strokeOpacity={0.1} strokeWidth={w} fill="none" />
        <Ring cx={at / 2} cy={at / 2} r={r} stroke={warn ? color.amber : "url(#ring)"} strokeWidth={w} strokeLinecap="round" fill="none" strokeDasharray={[Math.max(0.005, share) * round, round]} />
      </Svg>
    </View>
  );
}

/** The charge is over: what went in, what it cost, where the rest goes, and the stars. */
export function DoneStep({ x, onRate, onReceipt, onReport, onDone }: { x: Charge; onRate: (n: number, text?: string) => void; onReceipt: () => void; onReport: () => void; onDone: () => void }) {
  const bad = broke(x.why);
  const why = x.why && WHY_TEXT[x.why];
  /** the stars are given: a few words, if the driver likes */
  const [writing, setWriting] = React.useState(false);
  const [text, setText] = React.useState("");
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <View style={{ alignItems: "center" }}>
        {bad ? <Badge icon={CircleAlert} at={56} ink={color.amber} /> : <Badge icon={Check} at={56} bg={color.green} />}
        <T s="title2" center style={{ marginTop: space.m }}>
          {bad ? "Charging stopped early" : "Charging finished"}
        </T>
        <T s="footnote" c={color.text2} center>
          {x.c.site}, {x.c.label}
        </T>
        <T s="hero" center style={{ marginTop: space.m }}>
          {x.kwh.toFixed(1)}
          <T s="title2"> kWh</T>
        </T>
        <T s="subhead" center c={color.text2}>
          {x.by === "free" ? "Free for you" : x.by === "wallet" ? `${rupees(x.cost)} from your wallet` : `${rupees(x.cost)}, paid with ${PAY_NAME[x.by]}`}
        </T>
        <T s="subhead" center c={color.text2} style={{ marginTop: 2 }}>
          About {kmFor(x.kwh, x.car)} km of range added
        </T>
        {x.back >= 1 && x.by !== "wallet" ? (
          <T s="subhead" center c={color.greenText} style={{ marginTop: 2 }}>
            {rupees(x.back)} is on its way back to you
          </T>
        ) : null}
      </View>
      {why ? (
        <View accessibilityLiveRegion="polite" style={{ marginTop: space.l, padding: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: bad ? "rgba(251,191,36,0.10)" : "rgba(255,255,255,0.06)" }}>
          <T s="subhead" center>
            {why}
            {bad ? (x.by === "free" ? " Only what went into your car counts towards your free kWh." : " You pay only for what went into your car.") : ""}
          </T>
        </View>
      ) : null}
      {bad ? null : <View style={{ alignItems: "center", marginTop: why ? space.l : space.xl }}>
        <T s="footnote" c={color.text2}>
          {x.stars && !writing ? "Thank you for your rating" : "How was this charger?"}
        </T>
        <View style={{ flexDirection: "row" }}>
          {[1, 2, 3, 4, 5].map((n) => {
            const on = n <= (x.stars ?? 0);
            return (
              <Press
                key={n}
                label={`${n} ${n === 1 ? "star" : "stars"}`}
                selected={n === x.stars}
                buzz={false}
                onPress={() => {
                  haptic.pick();
                  onRate(n, x.review);
                  if (!x.review) setWriting(true);
                }}
              >
                <View style={{ width: 48, height: size.circle, alignItems: "center", justifyContent: "center" }}>
                  <Star size={28} strokeWidth={1.5} color={on ? color.amber : color.text3} fill={on ? color.amber : "none"} />
                </View>
              </Press>
            );
          })}
        </View>
      </View>}
      {writing ? (
        <>
          <TextInput
            accessibilityLabel="Write about this charger, not needed"
            placeholder="Write something for other drivers (optional)"
            placeholderTextColor={color.text3}
            selectionColor={color.greenText}
            keyboardAppearance="dark"
            multiline
            maxLength={300}
            value={text}
            onChangeText={setText}
            maxFontSizeMultiplier={1.4}
            style={[{ height: 92, marginTop: space.s, padding: space.m, paddingTop: space.m, borderRadius: radius.inner, backgroundColor: color.fill, color: color.text, fontSize: type.subhead.fontSize, lineHeight: 20, fontFamily: type.subhead.fontFamily, textAlignVertical: "top" }, { outlineStyle: "none" } as object]}
          />
          <View style={{ flexDirection: "row", gap: space.m, marginTop: space.m, marginHorizontal: space.l - pad }}>
            <Button title="Skip" quiet onPress={() => setWriting(false)} style={{ flex: 1 }} />
            <Button
              title="Submit"
              disabled={!text.trim()}
              onPress={() => {
                haptic.good();
                onRate(x.stars ?? 5, text);
                setWriting(false);
              }}
              style={{ flex: 1 }}
            />
          </View>
        </>
      ) : null}
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.l, marginHorizontal: space.l - pad, display: writing ? "none" : "flex" }}>
        <Button title="Receipt" icon={ReceiptText} quiet onPress={onReceipt} style={{ flex: 1 }} />
        <Button title="Done" onPress={onDone} style={{ flex: 1 }} />
      </View>
      {bad ? <Link title="Report a problem" onPress={onReport} /> : null}
    </View>
  );
}
