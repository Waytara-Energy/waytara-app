import * as React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { ChevronDown, type LucideIcon } from "lucide-react-native";
import { Press } from "./buttons";
import { haptic } from "./haptics";
import { T } from "./text";
import { color, space, spring } from "./tokens";

/** A line that opens to show more under it. */
export function Fold({ icon: Icon, title, value, line, children }: { icon: LucideIcon; title: string; value?: string; line?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const [inner, setInner] = React.useState(0);
  const a = useSharedValue(0);
  const box = useAnimatedStyle(() => ({ height: a.value * inner, opacity: a.value }));
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${a.value * 180}deg` }] }));
  return (
    <View style={line && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.24)" }}>
      <Press
        label={`${title}${value ? `, ${value}` : ""}. ${open ? "Close" : "Open"}`}
        selected={open}
        buzz={false}
        onPress={() => {
          haptic.pick();
          setOpen(!open);
          a.value = withSpring(open ? 0 : 1, spring.move);
        }}
      >
        <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.m }}>
          <View>
            <Icon size={18} strokeWidth={1.75} color={color.text2} />
          </View>
          <T s="subhead" style={{ flex: 1, fontFamily: "Poppins_500Medium" }}>
            {title}
          </T>
          {value ? (
            <T s="footnote" c={color.text2} numberOfLines={1} style={{ flexShrink: 1 }}>
              {value}
            </T>
          ) : null}
          <Animated.View style={turn}>
            <ChevronDown size={18} color={color.text3} />
          </Animated.View>
        </View>
      </Press>
      <Animated.View accessibilityElementsHidden={!open} importantForAccessibility={open ? "auto" : "no-hide-descendants"} pointerEvents={open ? "auto" : "none"} style={[{ overflow: "hidden" }, box]}>
        <View onLayout={(e) => setInner(Math.ceil(e.nativeEvent.layout.height))} style={{ position: "absolute", left: 0, right: 0, top: 0, paddingBottom: space.l }}>
          {children}
        </View>
      </Animated.View>
    </View>
  );
}
