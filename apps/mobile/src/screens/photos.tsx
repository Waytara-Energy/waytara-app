import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { Image, ScrollView, View } from "react-native";
import { Circle } from "@/ui/buttons";
import Svg, { Circle as Dot, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import type { Charger } from "@/data/chargers";
import { color, radius, space } from "@/ui/tokens";

const SMALL = 176;

/** Pictures of the station, to swipe. Without any, two drawings: the bay and the plug. */
export function Photos({ c, tall }: { c: Charger; /** how high, when not the usual */ tall?: number }) {
  const H = tall ?? SMALL;
  const [w, setW] = React.useState(0);
  const [at, setAt] = React.useState(0);
  const n = c.photos?.length || 2;
  const list = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const go = (i: number) => {
    const to = Math.max(0, Math.min(n - 1, i));
    list.current?.scrollTo({ x: to * w, animated: true });
    setAt(to);
  };
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={c.photos?.length ? `${n} ${n === 1 ? "photo" : "photos"} of ${c.site}` : "No photo of this station yet"}
      style={{ height: H, borderRadius: radius.card - space.l, borderCurve: "continuous", overflow: "hidden", backgroundColor: color.fill }}
    >
      <ScrollView ref={list} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => w && setAt(Math.round(e.nativeEvent.contentOffset.x / w))}>
        {w
          ? Array.from({ length: n }, (_, i) => (
              <View key={i} style={{ width: w, height: H }}>
                {c.photos?.length ? <Image source={c.photos[i]} resizeMode="cover" style={{ width: w, height: H }} /> : i ? <Plug /> : <Scene />}
              </View>
            ))
          : null}
      </ScrollView>
      {/* more than one picture: back and next in the bottom corners, each only when there is one to go to */}
      {n > 1 && at > 0 ? <Step side="left" label="Previous photo" onPress={() => go(at - 1)} /> : null}
      {n > 1 && at < n - 1 ? <Step side="right" label="Next photo" onPress={() => go(at + 1)} /> : null}
    </View>
  );
}

/** Back or next, in a bottom corner of the photos: the same round button as the others in the app. */
function Step({ side, label, onPress }: { side: "left" | "right"; label: string; onPress: () => void }) {
  return (
    <View style={{ position: "absolute", bottom: space.s, [side]: space.s }}>
      <Circle icon={side === "left" ? ChevronLeft : ChevronRight} label={label} onPress={onPress} />
    </View>
  );
}

/** The plug of a Type 2 charger, from the front. */
function Plug() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 340 176" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="wall" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#22302B" />
          <Stop offset="1" stopColor="#0C1311" />
        </LinearGradient>
      </Defs>
      <Rect width="340" height="176" fill="url(#wall)" />
      <Rect x="104" y="14" width="132" height="148" rx="26" fill="#E9EFEB" />
      <Rect x="104" y="14" width="132" height="8" rx="4" fill="#4ADE80" />
      <Path d="M133 70c0-9 6-14 14-14h46c8 0 14 5 14 14v16a37 37 0 0 1-74 0Z" fill="#0C1210" />
      <Path d="M141 72c0-5 4-8 8-8h42c4 0 8 3 8 8v14a29 29 0 0 1-58 0Z" fill="#1E2A26" />
      {[
        [158, 75, 4],
        [182, 75, 4],
        [151, 89, 6],
        [170, 89, 6],
        [189, 89, 6],
        [160, 104, 6],
        [180, 104, 6],
      ].map(([x, y, r]) => (
        <Dot key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#0C1210" stroke="#93A099" strokeWidth={1.5} />
      ))}
      <Path d="M236 120c44 0 30 44 74 44h40" stroke="#0C1210" strokeWidth="11" fill="none" />
      <Path d="m166 30-7 12h8l-3 10 12-14h-8l4-8Z" fill="#0B8C4C" />
    </Svg>
  );
}

/** Stands in until the site has a photo: a charging bay at dusk. */
function Scene() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 340 176" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#101C2B" />
            <Stop offset="0.6" stopColor="#2A4148" />
            <Stop offset="1" stopColor="#6B6A52" />
          </LinearGradient>
        </Defs>
        <Rect width="340" height="176" fill="url(#sky)" />
        <Path d="M0 112c30-18 52-8 78-20s50 6 84-4 60 8 90-4 60 6 88-2v60H0Z" fill="#12201A" />
        <Rect y="138" width="340" height="38" fill="#18211D" />
        <Path d="M34 46h272l10 12H24Z" fill="#0C1210" />
        <Rect x="40" y="58" width="260" height="3" fill="#4ADE80" />
        <Rect x="52" y="61" width="6" height="82" fill="#0C1210" />
        <Rect x="282" y="61" width="6" height="82" fill="#0C1210" />
        <Rect x="156" y="82" width="28" height="62" rx="6" fill="#E9EFEB" />
        <Rect x="161" y="88" width="18" height="14" rx="3" fill="#0B8C4C" />
        <Path d="M156 112c-16 0-12 20-26 18M184 112c16 0 12 20 26 18" stroke="#0C1210" strokeWidth="3" fill="none" />
        {[66, 206].map((x) => (
          <Path key={x} d={`M${x} 142v-12c0-5 4-7 10-8l8-12c2-3 5-4 9-4h14c4 0 7 1 9 4l7 12c5 1 8 3 8 8v12Z`} fill="#F4F7F5" />
        ))}
        {[80, 116, 220, 256].map((x) => (
          <Dot key={x} cx={x} cy={143} r={7} fill="#0C1210" stroke="#9AA6A0" strokeWidth={2} />
        ))}
      </Svg>
  );
}
