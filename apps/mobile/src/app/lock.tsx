import { Image, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowLeft, Zap } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { clockText, HOLD_MIN } from "@/data/booking";
import { CHARGERS, payPrice } from "@/data/chargers";
import { billOf, kwhText, minutesFor, minutesText, rupees } from "@/data/money";
import { WORDING } from "@/data/notices";
import { useStore } from "@/data/store";
import { goBack } from "@/ui/back";
import { Circle } from "@/ui/buttons";
import { useNow } from "@/ui/now";
import { T } from "@/ui/text";
import { color, margin, space } from "@/ui/tokens";

// Development only: a picture of the phone's lock screen, to judge the running charge (iPhone: a Live Activity; Android: a notification that
// stays) and the wording of the notifications. The real ones are drawn by the phone, outside the app.

const DATE = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" });

export default function Lock() {
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const s = useStore();
  const now = useNow(1000);
  const c = s.live?.c ?? CHARGERS[0];
  const run = s.live ?? { kwh: 18.6, target: 33.3, paid: 500 };
  const target = run.target ?? 10;
  const share = run.kwh / target;
  const left = minutesText(minutesFor(target - run.kwh, c.kw));
  const cost = rupees(billOf(run.paid, run.kwh, payPrice(c)).cost);
  const list = [
    WORDING.done(c.site, "33.3 kWh", "₹499.50"),
    WORDING.early(c.site, "the power went off"),
    WORDING.nostart(c.site),
    WORDING.soon(c.site, clockText(Math.ceil(now / 1_800_000) * 1_800_000)),
    WORDING.hold(c.site),
    WORDING.missed(c.site),
    WORDING.free("Phoenix Mall"),
    WORDING.refund("₹114"),
    WORDING.refused("₹185"),
    WORDING.answer("Q1OVSV"),
  ];
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <LinearGradient colors={["#0B3B2A", "#0A1B22", "#05070A"]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <ScrollView indicatorStyle="white" contentContainerStyle={{ paddingTop: Math.max(inset.top, margin), paddingHorizontal: margin, paddingBottom: Math.max(inset.bottom, margin) }}>
        {/* the Dynamic Island, small */}
        <View accessible accessibilityLabel={`Charging, ${left} left`} style={{ alignSelf: "center", height: 37, width: 232, borderRadius: 19, backgroundColor: "#000", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.m, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }}>
          <Zap size={18} color={color.greenText} fill={color.greenText} />
          <T s="footnote" c={color.greenText} maxFontSizeMultiplier={1} style={{ fontFamily: "Poppins_600SemiBold", fontVariant: ["tabular-nums"] }}>
            {run.kwh.toFixed(1)} kWh
          </T>
        </View>
        <T s="headline" center c={color.text2} style={{ marginTop: space.l }}>
          {DATE.format(now)}
        </T>
        <T s="hero" center maxFontSizeMultiplier={1} style={{ fontSize: 84, lineHeight: 96 }}>
          {clockText(now).replace(/ [ap]m/, "")}
        </T>

        <View style={[st.box, { padding: space.l, marginTop: space.l }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
            <Image source={require("../../assets/icon.png")} style={{ width: 36, height: 36, borderRadius: 9 }} />
            <View style={{ flex: 1 }}>
              <T s="headline" numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {c.site}
              </T>
              <T s="footnote" c={color.greenText} maxFontSizeMultiplier={1.2}>
                Charging, {c.kw} kW
              </T>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <T s="headline" maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>
                {left}
              </T>
              <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.2}>
                left
              </T>
            </View>
          </View>
          <View style={{ height: 10, borderRadius: 5, marginTop: space.l, backgroundColor: "rgba(255,255,255,0.16)", overflow: "hidden" }}>
            <LinearGradient colors={[color.greenTop, color.greenText]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${Math.min(100, share * 100)}%`, height: 10, borderRadius: 5 }} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: space.s }}>
            <T s="footnote" maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>
              {run.kwh.toFixed(1)} of {kwhText(target)}
            </T>
            <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>
              {cost} so far
            </T>
          </View>
        </View>

        <View style={{ gap: space.s, marginTop: space.m }}>
          {list.map((n, i) => (
            <View key={n.title} accessible style={[st.box, { flexDirection: "row", gap: space.m, padding: space.m + 2 }]}>
              <Image source={require("../../assets/icon.png")} style={{ width: 38, height: 38, borderRadius: 9 }} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", gap: space.s }}>
                  <T s="subhead" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ flex: 1, fontFamily: "Poppins_600SemiBold" }}>
                    {n.title}
                  </T>
                  <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.2}>
                    {i ? `${i * HOLD_MIN}m ago` : "now"}
                  </T>
                </View>
                <T s="footnote" c={color.text2} numberOfLines={3} maxFontSizeMultiplier={1.2}>
                  {n.body}
                </T>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={{ position: "absolute", left: margin, top: Math.max(inset.top, margin) }}>
        <Circle icon={ArrowLeft} label="Back" onPress={() => goBack(router)} inCard />
      </View>
    </View>
  );
}

const st = StyleSheet.create({ box: { borderRadius: 24, borderCurve: "continuous", backgroundColor: "rgba(20,28,25,0.82)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.2)" } });
