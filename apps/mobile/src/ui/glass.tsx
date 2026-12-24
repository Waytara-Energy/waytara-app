import * as React from "react";
import { AccessibilityInfo, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { BlurView } from "expo-blur";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import { LinearGradient } from "expo-linear-gradient";
import { color } from "./tokens";

// Liquid Glass for cards and floating buttons over the map, and only there (Apple: not in the content, never glass on glass).
// iOS 26 and later: Apple's own material. Elsewhere: a blur with a tint of the look (dark or light) and a lit edge. Reduce Transparency on: a solid card.

/** What the glass blurs on Android: the view behind it (expo-blur needs to be told). */
export const BlurTarget = React.createContext<React.RefObject<null> | null>(null);

const apple = Platform.OS === "ios" && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
/** Android cannot blur the map (its web view crashes when drawn into a blur), so a clear tint there only looked see-through:
 *  a nearly solid card with the same lit edge instead. */
const ANDROID = Platform.OS === "android";

function useReduceTransparency() {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => {
    if (Platform.OS !== "ios") return;
    void AccessibilityInfo.isReduceTransparencyEnabled().then(setOn);
    const s = AccessibilityInfo.addEventListener("reduceTransparencyChanged", setOn);
    return () => s.remove();
  }, []);
  return on;
}

export function Glass({ radius, style, interactive, children }: { radius: number; style?: StyleProp<ViewStyle>; interactive?: boolean; children?: React.ReactNode }) {
  const solid = useReduceTransparency();
  const target = React.useContext(BlurTarget);
  const shape: ViewStyle = { borderRadius: radius, borderCurve: "continuous", overflow: "hidden" };
  if (apple && !solid)
    return (
      <GlassView glassEffectStyle="regular" colorScheme={color.scheme} tintColor={color.glassTint} isInteractive={interactive} style={[shape, style]}>
        {children}
      </GlassView>
    );
  if (ANDROID && !solid)
    return (
      <View style={[shape, { backgroundColor: color.glassSolid }, style]}>
        <LinearGradient colors={["rgba(255,255,255,0.08)", "rgba(255,255,255,0.02)", "rgba(255,255,255,0)"]} locations={[0, 0.18, 1]} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, shape, { borderWidth: 1, borderColor: color.glassEdge }]} />
        {children}
      </View>
    );
  return (
    <View style={[shape, solid && { backgroundColor: color.solid }, style]}>
      {solid ? null : (
        <>
          <BlurView intensity={45} tint={color.scheme} blurTarget={target ?? undefined} blurMethod={target ? "dimezisBlurView" : undefined} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: color.glass }]} />
          <LinearGradient colors={["rgba(255,255,255,0.10)", "rgba(255,255,255,0.02)", "rgba(255,255,255,0)"]} locations={[0, 0.18, 1]} style={StyleSheet.absoluteFill} />
        </>
      )}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, shape, { borderWidth: 1, borderColor: color.glassEdge }]} />
      {children}
    </View>
  );
}
