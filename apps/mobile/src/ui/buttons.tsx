import * as React from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import type { LucideIcon } from "lucide-react-native";
import { Glass } from "./glass";
import { haptic } from "./haptics";
import { T } from "./text";
import { color, size, spring } from "./tokens";

/**
 * Anything that can be pressed: it gives way under the finger and springs back. Only one with a size of its own (flex, height) is filled by its
 * content. Without one, a child that grows makes the phone's layout (not the browser's) as tall as the screen or more.
 */
export function Press({ onPress, label, disabled, selected, style, children, buzz = true, slop }: { onPress?: () => void; label: string; disabled?: boolean; selected?: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode; buzz?: boolean; slop?: number }) {
  const down = useSharedValue(0);
  const own = StyleSheet.flatten(style);
  const fill = own?.flex !== undefined || own?.height !== undefined;
  const a = useAnimatedStyle(() => ({ transform: [{ scale: 1 - down.value * 0.04 }], opacity: 1 - down.value * 0.12 }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected }}
      // the browser does not pass "selected" on from accessibilityState for a button
      aria-selected={selected}
      disabled={disabled}
      hitSlop={slop}
      onPressIn={() => {
        down.value = withSpring(1, spring.press);
      }}
      onPressOut={() => {
        down.value = withSpring(0, spring.press);
      }}
      onPress={() => {
        if (buzz) haptic.tap();
        onPress?.();
      }}
      style={style}
    >
      <Animated.View style={[fill && { flexGrow: 1 }, a]}>{children}</Animated.View>
    </Pressable>
  );
}

/** A round button. Over the map it is glass; inside a card it is a plain fill. */
export function Circle({ icon: Icon, label, onPress, inCard, on, tint, busy, disabled, at = size.circle }: { icon: LucideIcon; label: string; onPress?: () => void; inCard?: boolean; on?: boolean; tint?: string; busy?: boolean; disabled?: boolean; at?: number }) {
  // in a view of its own, so a browser also draws it above the glass layers
  const glyph = (
    <View>
      {busy ? <ActivityIndicator size="small" color={tint ?? color.text} /> : <Icon size={20} strokeWidth={1.75} color={disabled ? color.text3 : (tint ?? color.text)} fill={on ? (tint ?? color.text) : "none"} />}
    </View>
  );
  const box: ViewStyle = { width: at, height: at, alignItems: "center", justifyContent: "center" };
  return (
    <Press label={label} onPress={onPress} disabled={disabled} selected={on} style={{ width: at, height: at }}>
      {inCard ? (
        <View style={[box, { borderRadius: at / 2, backgroundColor: color.fill, borderWidth: StyleSheet.hairlineWidth, borderColor: color.line }]}>{glyph}</View>
      ) : (
        <Glass radius={at / 2} interactive style={box}>
          {glyph}
        </Glass>
      )}
    </Press>
  );
}

/** The main action: green, one per screen. "quiet" is for a second choice, "danger" for an action that ends or removes something. */
/** The colour of a charger's state on its button: in use yellow, maintenance blue (out of service is shown as offline, grey). */
export type Tone = "inUse" | "service" | "fault";
const tones = (): Record<Tone, { fill: [string, string]; ink: string }> => ({
  inUse: { fill: ["#F0C75E", color.inUse], ink: "#1F1400" },
  service: { fill: ["#86B6F5", color.service], ink: "#061A36" },
  fault: { fill: ["#F87171", color.fault], ink: "#FFFFFF" },
});

export function Button({ title, label, icon: Icon, lead, onPress, disabled, quiet, danger, amber, tone: toneIn, style }: { title: string; label?: string; icon?: LucideIcon; /** a drawing before the title, in place of an icon */ lead?: React.ReactNode; onPress?: () => void; disabled?: boolean; quiet?: boolean; danger?: boolean; /** amber, for a charger that is in use */ amber?: boolean; /** a charger's state colour */ tone?: Tone; style?: StyleProp<ViewStyle> }) {
  const tone = toneIn ?? (amber ? "inUse" : undefined);
  const t = tone && !quiet && !danger ? tones()[tone] : undefined;
  // a lighter colour with dark text, so it reads well and is not muddy; on the accent, the accent's own text colour
  const accent = !quiet && !danger && !t && !disabled;
  const ink = t ? t.ink : disabled ? color.text3 : danger ? "#FFFFFF" : accent ? color.onGreen : color.text;
  // a browser cannot shrink a text until it fits: next to another button a longer one is set smaller
  const small = Platform.OS === "web" && StyleSheet.flatten(style)?.flex !== undefined && title.length + (Icon ? 4 : 0) > 11;
  return (
    <Press label={label ?? title} onPress={onPress} disabled={disabled} style={style}>
      <View style={[st.button, { borderColor: color.buttonEdge }, (quiet || (disabled && !t)) && { backgroundColor: color.fill, borderColor: color.line }, danger && { backgroundColor: color.danger }]}>
        {quiet || (disabled && !t) || danger ? null : <LinearGradient colors={t ? t.fill : [color.greenTop, color.green]} style={StyleSheet.absoluteFill} />}
        {lead ? <View>{lead}</View> : Icon ? (
          <View>
            <Icon size={20} strokeWidth={2} color={ink} />
          </View>
        ) : null}
        <T s="headline" c={ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[{ flexShrink: 1 }, small && { fontSize: 14 }]}>
          {title}
        </T>
      </View>
    </Press>
  );
}

/** A text button, still 44 pt high. */
export function Link({ title, onPress, disabled }: { title: string; onPress?: () => void; disabled?: boolean }) {
  return (
    <Press label={title} onPress={onPress} disabled={disabled}>
      <View style={{ minHeight: size.tap, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 }}>
        <T s="subhead" c={disabled ? color.text3 : color.text2}>
          {title}
        </T>
      </View>
    </Press>
  );
}

const st = StyleSheet.create({
  button: {
    minHeight: size.button,
    borderRadius: size.button / 2,
    borderWidth: 1,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
});
