import * as React from "react";
import { View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Circle as Ring, Path } from "react-native-svg";
import { Zap } from "lucide-react-native";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

const AT = 208;
const R = AT / 2;
/** one turn of the beam */
const TURN = 2000;
/** where chargers light up: the angle in degrees (clockwise from the top), how far out, and how big */
const FOUND: [angle: number, far: number, size: number][] = [
  [48, 0.62, 14],
  [128, 0.84, 11],
  [205, 0.5, 12],
  [292, 0.76, 15],
];
const SAYS = ["Looking around you", "Checking which ones are free", "Putting the nearest first"];

const point = (deg: number, r: number): [number, number] => [R + r * Math.sin((deg * Math.PI) / 180), R - r * Math.cos((deg * Math.PI) / 180)];
/** The tail of the beam: slices that fade out behind it. */
const TAIL = Array.from({ length: 44 }, (_, i) => {
  const [x1, y1] = point(-i * 2, R - 2);
  const [x2, y2] = point(-(i + 1) * 2 - 0.05, R - 2);
  return { d: `M${R} ${R}L${x1} ${y1}A${R - 2} ${R - 2} 0 0 0 ${x2} ${y2}Z`, o: 0.42 * (1 - i / 44) ** 1.6 };
});

/** A charger on the radar: it lights up when the beam passes and fades until the next turn. */
function Blip({ turn, angle, far, size }: { turn: SharedValue<number>; angle: number; far: number; size: number }) {
  const [x, y] = point(angle, far * (R - 8));
  const a = useAnimatedStyle(() => {
    const since = (((turn.value * 360 - angle) % 360) + 360) % 360;
    return { opacity: 0.18 + 0.82 * Math.max(0, 1 - since / 300), transform: [{ scale: 0.8 + 0.45 * Math.max(0, 1 - since / 60) }] };
  });
  return <Animated.View style={[{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: color.greenText, borderWidth: 2, borderColor: "rgba(255,255,255,0.85)" }, a]} />;
}

/** A ring that leaves the middle and fades. */
function Wave({ turn, shift }: { turn: SharedValue<number>; shift: number }) {
  const a = useAnimatedStyle(() => {
    const t = (turn.value + shift) % 1;
    return { opacity: 0.5 * (1 - t), transform: [{ scale: 0.28 + 0.72 * t }] };
  });
  return <Animated.View style={[{ position: "absolute", width: AT, height: AT, borderRadius: R, borderWidth: 1.5, borderColor: color.greenText }, a]} />;
}

/** While the chargers are loading: a radar around the driver, with a beam that finds them. */
export function FindingStep() {
  const turn = useSharedValue(0);
  const still = useReducedMotion();
  const [say, setSay] = React.useState(0);
  React.useEffect(() => {
    if (!still) turn.value = withRepeat(withTiming(1, { duration: TURN, easing: Easing.linear }), -1);
  }, [turn, still]);
  React.useEffect(() => {
    const t = setInterval(() => setSay((n) => Math.min(SAYS.length - 1, n + 1)), 900);
    return () => clearInterval(t);
  }, []);
  const beam = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  const heart = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.05 * Math.sin(turn.value * Math.PI * 4) }] }));
  return (
    <View style={{ padding: pad, alignItems: "center" }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: AT, height: AT, alignItems: "center", justifyContent: "center", marginTop: space.s }}>
        <Svg width={AT} height={AT} style={{ position: "absolute" }}>
          {[0.34, 0.67, 1].map((s) => (
            <Ring key={s} cx={R} cy={R} r={(R - 2) * s} stroke="#FFFFFF" strokeOpacity={0.12} strokeWidth={1} fill={s === 1 ? color.greenText : "none"} fillOpacity={0.05} />
          ))}
          <Path d={`M${R} 2V${AT - 2}M2 ${R}H${AT - 2}`} stroke="#FFFFFF" strokeOpacity={0.07} strokeWidth={1} />
        </Svg>
        {still ? null : (
          <>
            <Wave turn={turn} shift={0} />
            <Wave turn={turn} shift={0.5} />
            <Animated.View style={[{ position: "absolute", width: AT, height: AT }, beam]}>
              <Svg width={AT} height={AT}>
                {TAIL.map((s, i) => (
                  <Path key={i} d={s.d} fill={color.greenText} fillOpacity={s.o} />
                ))}
                <Path d={`M${R} ${R}V3`} stroke={color.greenText} strokeWidth={2} strokeLinecap="round" />
              </Svg>
            </Animated.View>
          </>
        )}
        {FOUND.map(([angle, far, size]) => (
          <Blip key={angle} turn={turn} angle={angle} far={far} size={size} />
        ))}
        <Animated.View style={[{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: color.green, borderWidth: 3, borderColor: "#FFFFFF" }, heart]}>
          <Zap size={24} color="#FFFFFF" fill="#FFFFFF" />
        </Animated.View>
      </View>
      <T s="title2" center style={{ marginTop: pad }}>
        Finding your nearest charge
      </T>
      <View accessibilityLiveRegion="polite" style={{ height: 24, marginTop: space.xs, alignSelf: "stretch", justifyContent: "center" }}>
        <Animated.View key={say} entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} style={{ position: "absolute", left: 0, right: 0 }}>
          <T s="subhead" c={color.text2} center>
            {SAYS[say]}
          </T>
        </Animated.View>
      </View>
    </View>
  );
}
