import * as React from "react";
import { View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

// While the chargers are loading: a WayTara car drives at night along a road through green hills, and the charging stations it passes light up.
// Drawn here (no picture files), in a round window. Each layer is two copies side by side that slide left: the far hills slowly, the road fast.

const AT = 208;
const R = AT / 2;
/** one loop of the clock; every layer slides a whole number of widths in it, so the loop has no seam */
const LOOP = 6000;
/** how many widths the road slides in one loop */
const ROAD_TURNS = 4;
const ROAD_Y = 146;
const CAR_X = 58;
const CAR_W = 64;
const SAYS = ["Looking around you", "Checking which ones are free", "Putting the nearest first"];

const SKY_TOP = "#03100A";
const SKY_LOW = "#0A2A1A";
const FAR = "#0E3A24";
const NEAR = "#11512F";
const TREE = "#0C6B3A";
const ROAD = "#18211C";
const GROUND = "#082214";
const CAR = "#F3F6F4";

/** A layer the width of the window, drawn twice and sliding left `turns` widths per loop. */
function Slide({ clock, turns, children }: { clock: SharedValue<number>; turns: number; children: React.ReactNode }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -((clock.value * turns) % 1) * AT }] }));
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: AT * 2, height: AT, flexDirection: "row" }, a]}>
      {[0, 1].map((k) => (
        <Svg key={k} width={AT} height={AT}>
          {children}
        </Svg>
      ))}
    </Animated.View>
  );
}

const tree = (x: number, base: number, h: number) => (
  <G key={x}>
    <Rect x={x - 1} y={base - 4} width={2} height={5} fill="#3B2A1C" />
    <Path d={`M${x} ${base - h}L${x + h * 0.36} ${base - 3}H${x - h * 0.36}Z`} fill={TREE} />
  </G>
);

/** Where a station is now (its middle, from the window's left edge): it rides on the road and comes in again from the right. */
const stationAt = (clock: number, shift: number) => {
  "worklet";
  const x = (((shift - clock * ROAD_TURNS) % 1) + 1) % 1;
  return x * (AT + 40) - 20;
};

/** A charging station by the road. It glows while the car passes it. */
function Station({ clock, shift }: { clock: SharedValue<number>; shift: number }) {
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: stationAt(clock.value, shift) }] }));
  const glow = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(stationAt(clock.value, shift) - (CAR_X + CAR_W / 2)) / 46);
    return { opacity: 0.12 + 0.6 * near, transform: [{ scale: 0.8 + 0.5 * near }] };
  });
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: ROAD_Y - 40, width: 0, height: 40 }, move]}>
      <Animated.View style={[{ position: "absolute", left: -16, top: 4, width: 32, height: 32, borderRadius: 16, backgroundColor: color.greenText }, glow]} />
      <Svg width={24} height={40} style={{ position: "absolute", left: -12, top: 0 }}>
        <Rect x={5} y={10} width={14} height={28} rx={3} fill={color.green} />
        <Rect x={8} y={14} width={8} height={7} rx={1.5} fill="#062012" />
        <Path d="M12.8 15.2L10.4 18.4H12.2L11.2 20.6L13.8 17.4H12Z" fill={color.greenText} />
        <Path d="M19 24Q23 24 23 29V36" stroke="#9FB3A7" strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <Rect x={3} y={37} width={18} height={3} rx={1} fill="#2C3A32" />
      </Svg>
    </Animated.View>
  );
}

/** A wheel that turns as the road goes by. */
function Wheel({ clock, x }: { clock: SharedValue<number>; x: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${clock.value * 360 * 14}deg` }] }));
  return (
    <Animated.View style={[{ position: "absolute", left: x - 6, top: 18, width: 12, height: 12 }, a]}>
      <Svg width={12} height={12}>
        <Circle cx={6} cy={6} r={5.6} fill="#111613" />
        <Circle cx={6} cy={6} r={3} fill="#5E6E65" />
        <Path d="M6 3.4V8.6M3.4 6H8.6" stroke="#111613" strokeWidth={1.1} />
      </Svg>
    </Animated.View>
  );
}

/** The car: white, with the green WayTara line and a bolt on the door; its headlight lights the road ahead. */
function Car({ clock }: { clock: SharedValue<number> }) {
  const bounce = useAnimatedStyle(() => ({ transform: [{ translateY: Math.sin(clock.value * Math.PI * 2 * 18) * 0.7 }] }));
  return (
    <View style={{ position: "absolute", left: CAR_X, top: ROAD_Y + 2, width: CAR_W + 46, height: 32 }}>
      <Svg width={CAR_W + 46} height={32} style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id="beam" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#FFF4C2" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#FFF4C2" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={`M${CAR_W - 3} 14L${CAR_W + 46} 7V30L${CAR_W - 3} 18Z`} fill="url(#beam)" />
        <Ellipse cx={CAR_W / 2} cy={28} rx={CAR_W / 2 - 2} ry={2.6} fill="#000" opacity={0.55} />
      </Svg>
      <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: CAR_W, height: 32 }, bounce]}>
        <Svg width={CAR_W} height={26}>
          <Path d="M3 19Q3 13.5 9 12.6L18 11.4Q25 3.5 35 3.5H42Q50 3.5 56 11L60 12.6Q63 13.6 63 18V20.5Q63 23 60.5 23H5.5Q3 23 3 20.5Z" fill={CAR} />
          <Path d="M21.5 11.2Q26.5 6.6 33 6.6H36V11.2Z" fill="#0B2A1B" />
          <Path d="M39 6.6H42Q48 6.6 52.4 11.2H39Z" fill="#0B2A1B" />
          <Rect x={7} y={15.6} width={53} height={2} rx={1} fill={color.green} />
          <Path d="M38.6 12.8L35.4 17.2H37.8L36.4 20.4L40 15.8H37.6Z" fill={color.green} />
          <Circle cx={61} cy={15} r={1.6} fill="#FFE9A8" />
          <Rect x={3} y={14.6} width={2} height={2.4} rx={1} fill="#E5484D" />
        </Svg>
        <Wheel clock={clock} x={15} />
        <Wheel clock={clock} x={50} />
      </Animated.View>
    </View>
  );
}

const STARS: [number, number, number][] = [
  [36, 34, 1.2],
  [70, 20, 0.9],
  [128, 30, 1.3],
  [176, 62, 0.9],
  [96, 56, 0.8],
  [186, 30, 1],
];

/** The drive itself, in a round window. With "reduce motion" on, it stands still. */
export function Drive() {
  const clock = useSharedValue(0);
  const still = useReducedMotion();
  React.useEffect(() => {
    if (!still) clock.value = withRepeat(withTiming(1, { duration: LOOP, easing: Easing.linear }), -1);
  }, [clock, still]);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: AT, height: AT, borderRadius: R, overflow: "hidden", borderWidth: 2, borderColor: "rgba(74,222,128,0.35)" }}>
      <Svg width={AT} height={AT} style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={SKY_TOP} />
            <Stop offset="1" stopColor={SKY_LOW} />
          </LinearGradient>
        </Defs>
        <Rect width={AT} height={AT} fill="url(#sky)" />
        {STARS.map(([x, y, r]) => (
          <Circle key={x} cx={x} cy={y} r={r} fill="#FFFFFF" opacity={0.6} />
        ))}
        <Circle cx={148} cy={46} r={11} fill="#E9F5EC" opacity={0.9} />
        <Circle cx={153} cy={42} r={10} fill={SKY_TOP} />
      </Svg>
      <Slide clock={clock} turns={1}>
        <Path d="M0 112Q26 90 52 104T104 100T156 106T208 112V150H0Z" fill={FAR} />
      </Slide>
      <Slide clock={clock} turns={2}>
        <Path d="M0 130Q35 110 70 124T140 120T208 130V150H0Z" fill={NEAR} />
        {[tree(24, 127, 20), tree(42, 125, 14), tree(104, 126, 22), tree(170, 124, 17), tree(186, 128, 12)]}
      </Slide>
      <Svg width={AT} height={AT} style={{ position: "absolute" }}>
        <Rect y={ROAD_Y - 4} width={AT} height={38} fill={ROAD} />
        <Rect y={ROAD_Y - 5} width={AT} height={1.5} fill="#2E3D34" />
        <Rect y={ROAD_Y + 34} width={AT} height={AT - ROAD_Y - 34} fill={GROUND} />
      </Svg>
      <Slide clock={clock} turns={ROAD_TURNS}>
        {[0, 1, 2, 3].map((k) => (
          <Rect key={k} x={k * 52 + 6} y={ROAD_Y + 32} width={26} height={2} rx={1} fill="#D9E2DC" opacity={0.55} />
        ))}
      </Slide>
      <Station clock={clock} shift={0.25} />
      <Station clock={clock} shift={0.75} />
      <Car clock={clock} />
    </View>
  );
}

/** While the chargers are loading. */
export function FindingStep() {
  const [say, setSay] = React.useState(0);
  React.useEffect(() => {
    const t = setInterval(() => setSay((n) => Math.min(SAYS.length - 1, n + 1)), 900);
    return () => clearInterval(t);
  }, []);
  return (
    <View style={{ padding: pad, alignItems: "center" }}>
      <View style={{ marginTop: space.s }}>
        <Drive />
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
