import * as React from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle as Dot, ClipPath, Defs, G, Path } from "react-native-svg";
import { T } from "@/ui/text";
import { pad } from "@/ui/tokens";

// The pin with the magnifier from the Figma design, drawn as lines: the magnifier looks around inside the pin while chargers are loading.
export function FindingStep() {
  const a = useSharedValue(0);
  const still = useReducedMotion();
  React.useEffect(() => {
    if (!still) a.value = withRepeat(withTiming(Math.PI * 2, { duration: 2200, easing: Easing.linear }), -1);
  }, [a, still]);
  const lens = useAnimatedStyle(() => ({ transform: [{ translateX: Math.cos(a.value) * 5 }, { translateY: Math.sin(a.value) * 5 }] }));
  return (
    <View accessibilityLiveRegion="polite" style={{ padding: pad, paddingBottom: pad + 16 }}>
      <T s="title2">{"Finding the nearest\nchargers"}</T>
      <View style={{ width: 112, height: 144, alignSelf: "center", marginTop: pad }}>
        <Svg width={112} height={144} viewBox="0 0 112 144">
          <Path d="M56 144C40 116 4 92 4 54a52 52 0 0 1 104 0c0 38-36 62-52 90Z" fill="#1FB573" />
        </Svg>
        <Animated.View style={[{ position: "absolute", left: 14, top: 12 }, lens]}>
          <Svg width={96} height={88} viewBox="0 0 96 88">
            <Defs>
              <ClipPath id="lens">
                <Dot cx={41} cy={41} r={32} />
              </ClipPath>
            </Defs>
            <G clipPath="url(#lens)">
              <Dot cx={41} cy={41} r={32} fill="#2BC383" />
              <Path d="M4 30 80 18M8 58l70-16M22 4l10 76M52 2l8 78M32 45l26-4 3 17-26 5Z" stroke="#0B7A48" strokeWidth={2.5} fill="none" />
            </G>
            <Dot cx={41} cy={41} r={33} stroke="#000" strokeWidth={9} fill="none" />
            <Path d="m66 62 18 12" stroke="#000" strokeWidth={11} strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}
