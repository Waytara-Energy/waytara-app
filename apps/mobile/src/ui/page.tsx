import * as React from "react";
import { Platform, ScrollView, Switch, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { ArrowLeft, ChevronRight, type LucideIcon } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { goBack } from "./back";
import { Circle, Press } from "./buttons";
import { haptic } from "./haptics";
import { Badge, Tick } from "./parts";
import { T } from "./text";
import { color, margin, pad, space, widest } from "./tokens";

const MIDDLE = { width: "100%", maxWidth: widest.page, alignSelf: "center" } as const;

/** A page that is pushed over the map: back, a title, and what scrolls. `foot` stays at the bottom. */
/** `back`: where Back goes when the page was opened by its address (nothing to go back to). */
export function Page({ title, right, foot, head, back, plain, children }: { title: string; right?: React.ReactNode; foot?: React.ReactNode; head?: React.ReactNode; back?: Href; /** the page brings its own list (a long one, drawn as it scrolls) in place of the scrolling body */ plain?: boolean; children?: React.ReactNode }) {
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const bottom = Math.max(inset.bottom, margin);
  return (
    <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: Math.max(inset.top, margin) }}>
      <View style={[MIDDLE, { flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: margin, minHeight: 48 }]}>
        <Circle icon={ArrowLeft} label="Back" onPress={() => goBack(router, back)} inCard />
        <T s="title2" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </T>
        {right}
      </View>
      {head ? <View style={MIDDLE}>{head}</View> : null}
      {plain ? (
        <View style={{ flex: 1 }}>{children}</View>
      ) : (
      <ScrollView indicatorStyle="white" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets style={{ flex: 1 }} contentContainerStyle={{ ...MIDDLE, padding: margin, paddingTop: space.l, paddingBottom: foot ? space.l : bottom, gap: pad }}>
        {children}
      </ScrollView>
      )}
      {foot ? <View style={{ ...MIDDLE, paddingHorizontal: margin, paddingTop: space.m, paddingBottom: bottom }}>{foot}</View> : null}
    </View>
  );
}

/** Rows that belong together, in one rounded surface, with a small heading above and a note below. */
export function Group({ title, note, children }: { title?: string; note?: string; children: React.ReactNode }) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View>
      {title ? (
        <T s="footnote" c={color.text2} accessibilityRole="header" style={{ marginLeft: space.l, marginBottom: space.s }}>
          {title}
        </T>
      ) : null}
      <View style={{ borderRadius: pad, borderCurve: "continuous", overflow: "hidden", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        {rows.map((r, i) => (
          <View key={i}>
            {i ? <View style={{ height: 1, marginLeft: space.l, backgroundColor: color.line }} /> : null}
            {r}
          </View>
        ))}
      </View>
      {note ? (
        <T s="footnote" c={color.text3} style={{ marginHorizontal: space.l, marginTop: space.s }}>
          {note}
        </T>
      ) : null}
    </View>
  );
}

/** One row: an icon, a title with a line under it, and a value, a switch or an arrow on the right. */
export function Row({ icon, title, sub, value, valueTint, tint, onPress, toggle, onToggle }: { icon?: LucideIcon; title: string; sub?: string; value?: string; valueTint?: string; tint?: string; onPress?: () => void; toggle?: boolean; onToggle?: (on: boolean) => void }) {
  const body = (
    <View accessible={!onPress && !onToggle} style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m - 2 }}>
      {icon ? <Badge icon={icon} at={36} ink={tint} /> : null}
      <View style={{ flex: 1 }}>
        <T s="body" c={tint}>
          {title}
        </T>
        {sub ? (
          <T s="footnote" c={color.text2}>
            {sub}
          </T>
        ) : null}
      </View>
      {value ? (
        <T s="body" c={valueTint ?? color.text2} style={{ flexShrink: 1, textAlign: "right", fontVariant: ["tabular-nums"] }}>
          {value}
        </T>
      ) : null}
      {onToggle ? <Switch accessibilityLabel={title} value={toggle} onValueChange={onToggle} trackColor={{ true: color.greenTop, false: "rgba(255,255,255,0.2)" }} thumbColor={Platform.OS === "ios" ? undefined : "#FFFFFF"} ios_backgroundColor="rgba(255,255,255,0.2)" {...(Platform.OS === "web" ? { activeThumbColor: "#FFFFFF" } : null)} /> : onPress ? <ChevronRight size={18} color={color.text3} /> : null}
    </View>
  );
  return onPress ? (
    <Press label={[title, sub, value].filter(Boolean).join(", ")} onPress={onPress} buzz={false}>
      {body}
    </Press>
  ) : (
    body
  );
}

/** When there is nothing to list yet. */
export function Empty({ icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: pad }}>
      <Badge icon={icon} at={56} />
      <T s="headline" center style={{ marginTop: space.l }}>
        {title}
      </T>
      <T s="subhead" c={color.text2} center style={{ marginTop: space.xs }}>
        {text}
      </T>
    </View>
  );
}

/** One of several, with a tick. */
export function Choice({ title, sub, on, onPress }: { title: string; sub?: string; on: boolean; onPress: () => void }) {
  return (
    <Press
      label={sub ? `${title}, ${sub}` : title}
      selected={on}
      buzz={false}
      onPress={() => {
        haptic.pick();
        onPress();
      }}
    >
      <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m - 2 }}>
        <View style={{ flex: 1 }}>
          <T s="body">{title}</T>
          {sub ? (
            <T s="footnote" c={color.text2}>
              {sub}
            </T>
          ) : null}
        </View>
        <Tick on={on} />
      </View>
    </Press>
  );
}
