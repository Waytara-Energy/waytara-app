import * as React from "react";
import { Keyboard, Platform, ScrollView, Switch, TextInput, View, type NativeSyntheticEvent, type NativeScrollEvent } from "react-native";
import { useRouter, type Href } from "expo-router";
import { ArrowLeft, ChevronRight, type LucideIcon } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { goBack } from "./back";
import { Circle, Press } from "./buttons";
import { haptic } from "./haptics";
import { Badge, Tick } from "./parts";
import { T } from "./text";
import { bgAlpha, color, margin, pad, space, widest } from "./tokens";

const MIDDLE = { width: "100%", maxWidth: widest.page, alignSelf: "center" } as const;

/** Android draws the app under the keyboard (edge to edge), so a page does not shrink when it opens: the page gets room at the bottom for the
 * keyboard, and the box being typed in is scrolled up above it. (iPhone does this itself: automaticallyAdjustKeyboardInsets.) */
function useKeyboardRoom(scroller: React.RefObject<React.ComponentRef<typeof ScrollView> | null>, offset: React.RefObject<number>, headH: number) {
  const [room, setRoom] = React.useState(0);
  React.useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      const keyTop = e.endCoordinates.screenY;
      setRoom(e.endCoordinates.height);
      // after the room is there, bring the box in use between the header and the keyboard
      setTimeout(() => {
        const box = TextInput.State.currentlyFocusedInput() as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
        box?.measureInWindow?.((_x, y, _w, h) => {
          const below = y + h + space.l - keyTop;
          const above = headH + space.s - y;
          if (below > 0) scroller.current?.scrollTo({ y: offset.current + below, animated: true });
          else if (above > 0) scroller.current?.scrollTo({ y: Math.max(0, offset.current - above), animated: true });
        });
      }, 60);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setRoom(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [scroller, offset, headH]);
  return room;
}

/** A page that is pushed over the map: back, a title, and what scrolls. `foot` stays at the bottom. */
/** `back`: where Back goes when the page was opened by its address (nothing to go back to). */
/** Like the map: the header and the buttons at the bottom float over the page, which scrolls under them and fades out at both ends. */
export function Page({ title, right, foot, head, back, plain, children }: { title: string; right?: React.ReactNode; foot?: React.ReactNode; head?: React.ReactNode; back?: Href; /** the page brings its own list (a long one, drawn as it scrolls) in place of the scrolling body; it gets `topRoom` from PageRoom */ plain?: boolean; children?: React.ReactNode }) {
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const bottom = Math.max(inset.bottom, margin);
  const top = Math.max(inset.top, margin);
  const [headH, setHeadH] = React.useState(top + 48 + space.s);
  const [footH, setFootH] = React.useState(0);
  const scroller = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offset = React.useRef(0);
  const keyRoom = useKeyboardRoom(scroller, offset, headH);
  const onScroll = React.useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      {plain ? (
        <PageRoom.Provider value={{ top: headH, bottom: foot ? footH : bottom }}>
          <View style={{ flex: 1 }}>{children}</View>
        </PageRoom.Provider>
      ) : (
        <ScrollView ref={scroller} onScroll={onScroll} scrollEventThrottle={32} indicatorStyle={color.scheme === "dark" ? "white" : "black"} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets style={{ flex: 1 }} contentContainerStyle={{ ...MIDDLE, padding: margin, paddingTop: headH + space.s, paddingBottom: (foot ? footH + space.l : bottom) + keyRoom, gap: pad }}>
          {children}
        </ScrollView>
      )}
      <View pointerEvents="box-none" onLayout={(e) => setHeadH(Math.ceil(e.nativeEvent.layout.height))} style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: top, paddingBottom: space.s }}>
        <LinearGradient pointerEvents="none" colors={[color.bg, bgAlpha(0.92), bgAlpha(0)]} locations={[0, 0.7, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: -space.xl }} />
        <View style={[MIDDLE, { flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: margin, minHeight: 48 }]}>
          <Circle icon={ArrowLeft} label="Back" onPress={() => goBack(router, back)} inCard />
          <T s="title2" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
            {title}
          </T>
          {right}
        </View>
        {head ? <View style={MIDDLE}>{head}</View> : null}
      </View>
      {foot ? (
        <View pointerEvents="box-none" onLayout={(e) => setFootH(Math.ceil(e.nativeEvent.layout.height))} style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <LinearGradient pointerEvents="none" colors={[bgAlpha(0), bgAlpha(0.92), color.bg]} locations={[0, 0.45, 1]} style={{ position: "absolute", top: -space.xl, left: 0, right: 0, bottom: 0 }} />
          <View style={{ ...MIDDLE, paddingHorizontal: margin, paddingTop: space.m, paddingBottom: bottom }}>{foot}</View>
        </View>
      ) : null}
    </View>
  );
}

/** The room a plain page's own list leaves at the top (under the floating header) and at the bottom. */
export const PageRoom = React.createContext({ top: 0, bottom: 0 });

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
      {onToggle ? <Switch accessibilityLabel={title} value={toggle} onValueChange={onToggle} trackColor={{ true: color.greenTop, false: color.fillPressed }} thumbColor={Platform.OS === "ios" ? undefined : "#FFFFFF"} ios_backgroundColor="rgba(255,255,255,0.2)" {...(Platform.OS === "web" ? { activeThumbColor: "#FFFFFF" } : null)} /> : onPress ? <ChevronRight size={18} color={color.text3} /> : null}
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
