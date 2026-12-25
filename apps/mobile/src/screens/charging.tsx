import * as React from "react";
import { TextInput, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle as Ring, Defs, LinearGradient, Stop } from "react-native-svg";
import { Car, Check, CircleAlert, ReceiptText, Star } from "lucide-react-native";
import { Button, Link, Press } from "@/ui/buttons";
import { CarPictureView } from "@/ui/car-picture";
import { haptic } from "@/ui/haptics";
import { useShort } from "@/ui/keypad";
import { Badge } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, size, space, type } from "@/ui/tokens";
import { carPicture } from "@/data/car-picture";
import { payPrice } from "@/data/chargers";
import { broke, WHY_TEXT } from "@/data/ending";
import { billOf, kwh2, kwhText, minutesFor, minutesText, rupees } from "@/data/money";
import { kmFor } from "@/data/vehicles";
import { PAY_NAME, type Charge, type Live } from "@/data/store";
import { Top } from "./amount";

/** A charge that is running: the kWh in a ring that fills up, what it costs so far, and stopping it. */
export function ChargingStep({ live, onStop }: { live: Live; onStop: () => Promise<string | null> }) {
  const [sure, setSure] = React.useState(false);
  const [stopping, setStopping] = React.useState(false);
  const [wrong, setWrong] = React.useState("");
  // the charger should have stopped by now: the button comes back
  React.useEffect(() => {
    if (!stopping) return;
    const t = setTimeout(() => setStopping(false), 40_000);
    return () => clearTimeout(t);
  }, [stopping]);
  const stop = async () => {
    setWrong("");
    setStopping(true);
    const e = await onStop();
    if (!e) return;
    haptic.bad();
    setStopping(false);
    setWrong(e);
  };
  const short = useShort();
  const { target } = live;
  // the kWh are in: the server has told the charger to stop. If it still runs after a minute and a half, the stop button comes back
  const full = isFull(live) && !live.lost;
  const [slow, setSlow] = React.useState(false);
  React.useEffect(() => {
    if (!full) return;
    const t = setTimeout(() => setSlow(true), 90_000);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [full]);
  const finishing = full && !slow;
  // nothing was paid before: the bill of the site, or a charge without an end
  const { cost, back } = live.by === "bill" || target === null ? { cost: Math.round(live.kwh * payPrice(live.c) * 100) / 100, back: 0 } : billOf(live.paid, live.kwh, payPrice(live.c));
  const kw = live.kw ?? live.c.kw;
  const left = target === null ? "Until full" : kw ? minutesText(minutesFor(Math.max(0, target - live.kwh), kw)) : "…";
  const at = short ? 176 : 208;
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      {/* only a lost connection is said up here: that it charges is clear from the screen itself */}
      <Top c={live.c}>{live.lost ? <Pulse lost /> : null}</Top>
      {carPicture(live.car) ? (
        <CarCharging live={live} short={short} />
      ) : (
      <>
      <View accessible accessibilityLabel={soFar(live)} style={{ width: at, height: at, alignSelf: "center", alignItems: "center", justifyContent: "center", marginTop: short ? space.m : space.l, marginBottom: short ? space.m : space.l }}>
        <Progress at={at} share={target === null ? 1 : Math.min(1, live.kwh / target)} />
        <T s="hero" maxFontSizeMultiplier={1} style={{ fontSize: 56, lineHeight: 64, fontVariant: ["tabular-nums"] }}>
          {live.kwh.toFixed(2)}
        </T>
        <T s="subhead" c={color.text2} maxFontSizeMultiplier={1.2}>
          {target === null || isFull(live) ? "kWh" : `of ${kwhText(target)}`}
        </T>
      </View>
      <Range km={kmFor(live.kwh, live.car)} of={target === null ? null : kmFor(target, live.car)} />
      </>
      )}
      <View style={{ flexDirection: "row" }}>
        <Stat label="Time left" value={left} />
        <Stat label="Power" value={kw ? `${Math.round(kw * 10) / 10} kW` : "…"} line />
        <Stat label="So far" value={live.by === "free" ? "Free" : rupees(cost)} line />
      </View>
      {finishing ? (
        <T s="footnote" c={color.text2} center accessibilityLiveRegion="polite" style={{ marginTop: space.l }}>
          Your charge is complete. The charger stops by itself in a moment.
        </T>
      ) : live.lost || sure ? (
      <T s="footnote" c={color.text2} center style={{ marginTop: space.l }}>
        {live.lost ? "The charger has lost its connection. Your car charges on, and the numbers catch up. To stop now, unlock your car and take the plug out." : !sure ? "" : live.by === "free" ? "Only what you have charged counts towards your free kWh." : live.by === "bill" ? `${rupees(cost)} is written on the bill of the site.` : live.by === "wallet" || live.by === "family" ? `${rupees(live.paid)} set aside. Only what you charge is taken from ${live.by === "wallet" ? "your" : "the"} wallet.` : `${rupees(back)} goes back to where you paid from.`}
      </T>
      ) : null}
      {wrong ? (
        <T s="footnote" c={color.red} center accessibilityLiveRegion="assertive">
          {wrong}
        </T>
      ) : null}
      <View style={{ flexDirection: "row", gap: space.m, marginTop: short ? space.l : space.xl, marginHorizontal: space.l - pad }}>
        {finishing ? (
          <Button title="Finishing" quiet disabled style={{ flex: 1 }} />
        ) : stopping ? (
          <Button title="Stopping" quiet disabled style={{ flex: 1 }} />
        ) : sure && !live.lost ? (
          <>
            <Button title="Keep charging" quiet onPress={() => setSure(false)} style={{ flex: 1 }} />
            <Button title="Stop now" danger onPress={() => void stop()} style={{ flex: 1 }} />
          </>
        ) : (
          <Button title="Stop charging" quiet disabled={live.lost} onPress={() => setSure(true)} style={{ flex: 1 }} />
        )}
      </View>
    </View>
  );
}

/** Everything that was asked for is in the car. Meter readings come some seconds apart, so it can be a little more. */
const isFull = (live: Live) => live.target !== null && live.kwh >= live.target;
/** "0.2 of 0.5 kWh"; only "0.6 kWh" once it is full, never "0.6 of 0.5 kWh" */
const soFar = (live: Live) => (live.target === null || isFull(live) ? kwhText(live.kwh) : `${kwh2(live.kwh)} of ${kwhText(live.target)}`);

/** The person's own car, with a thin bar that fills toward the target, the kWh and the range added under it. */
function CarCharging({ live, short }: { live: Live; short: boolean }) {
  const { target } = live;
  const share = target === null ? null : Math.min(1, live.kwh / target);
  const km = kmFor(live.kwh, live.car);
  return (
    <View accessible accessibilityLabel={`${soFar(live)}, about ${km} kilometres of range added`} style={{ marginTop: short ? space.l : space.xl, marginBottom: short ? space.l : space.xl }}>
      {/* as wide as the bar under it: the car lines up with both edges */}
      <CarPictureView car={live.car} width="100%" style={{ alignSelf: "center", maxWidth: 420 }} />
      {share === null ? null : (
        <View style={{ height: 4, borderRadius: 2, backgroundColor: color.line, marginTop: short ? space.l : space.xl, overflow: "hidden" }}>
          <View style={{ width: `${Math.max(2, share * 100)}%`, height: 4, borderRadius: 2, backgroundColor: color.greenText }} />
        </View>
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: space.s }}>
        <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>
          {soFar(live)}
        </T>
        <T s="footnote" c={color.greenText} maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>
          +{km} km range
        </T>
      </View>
    </View>
  );
}

/** How much further the car goes with what is in it now, worked out from the battery and the range of this car. */
function Range({ km, of }: { km: number; of: number | null }) {
  return (
    <View accessible accessibilityLabel={of === null ? `About ${km} kilometres of range added` : `About ${km} of ${of} kilometres of range added`} style={{ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: space.s, height: 40, paddingHorizontal: space.l, marginBottom: space.l, borderRadius: 20, backgroundColor: color.greenFill }}>
      <Car size={18} color={color.greenText} />
      <T s="subhead" c={color.greenText} maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold", fontVariant: ["tabular-nums"] }}>
        +{km} km
      </T>
      <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>
        range added{of === null ? "" : `, ${of} km in all`}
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
        <Ring cx={at / 2} cy={at / 2} r={r} stroke={color.text} strokeOpacity={0.1} strokeWidth={w} fill="none" />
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
          {x.kwh.toFixed(2)}
          <T s="title2"> kWh</T>
        </T>
        <T s="subhead" center c={color.text2}>
          {x.test ? "A test: nothing was taken" : x.by === "free" ? "Free for you" : x.by === "bill" ? `${rupees(x.cost)} on the monthly bill of the site` : x.by === "wallet" || x.by === "family" ? `${rupees(x.cost)} taken${x.paid > x.cost ? `, ${rupees(Math.round((x.paid - x.cost) * 100) / 100)} back` : ""}` : `${rupees(x.cost)}, paid with ${PAY_NAME[x.by]}`}
        </T>
        <T s="subhead" center c={color.text2} style={{ marginTop: 2 }}>
          About {kmFor(x.kwh, x.car)} km of range added
        </T>
        {x.back >= 1 && !["wallet", "family"].includes(x.by) ? (
          <T s="subhead" center c={color.greenText} style={{ marginTop: 2 }}>
            {rupees(x.back)} is on its way back to you
          </T>
        ) : null}
      </View>
      {why ? (
        <View accessibilityLiveRegion="polite" style={{ marginTop: space.l, padding: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: bad ? color.amberFill : color.well }}>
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
            accessibilityLabel="Write a review of this charger"
            placeholder="How was charging here?"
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
