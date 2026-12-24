import * as React from "react";
import { Modal, Pressable, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleAlert, Info, TriangleAlert, type LucideIcon } from "lucide-react-native";
import { Button } from "./buttons";
import { Badge } from "./parts";
import { T } from "./text";
import { color, edge, pad, radius, space, widest } from "./tokens";

/** One button of a message: a quiet way out, the thing to do, or something that cannot be taken back. */
export interface Way {
  text: string;
  kind?: "cancel" | "go" | "danger";
  run?: () => void;
}

/** A message in the app's own card, never the phone's box. */
export interface Ask {
  title: string;
  text?: string;
  tone?: "info" | "warn" | "danger";
  ways: Way[];
}

// one message at a time; the next waits until it is closed
let queue: Ask[] = [];
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());

/** Shows a message in the app's card. */
export function ask(a: Ask) {
  queue = [...queue, a];
  tell();
}

function close(run?: () => void) {
  queue = queue.slice(1);
  tell();
  // after the card has gone, so what runs can open its own
  if (run) setTimeout(run, 120);
}

const ICON: Record<NonNullable<Ask["tone"]>, LucideIcon> = { info: Info, warn: CircleAlert, danger: TriangleAlert };

/** Draws the message that is up, over every screen, at the bottom like the cards over the map. Once, in the root. */
export function DialogHost() {
  const now = React.useSyncExternalStore(
    (f) => {
      heard.add(f);
      return () => heard.delete(f);
    },
    () => queue[0] ?? null,
    () => null,
  );
  const insets = useSafeAreaInsets();
  if (!now) return null;
  const tone = now.tone ?? "info";
  const cancel = now.ways.find((w) => w.kind === "cancel");
  // two buttons side by side; more stand one under the other
  const stack = now.ways.length > 2;
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close(cancel?.run)}>
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={{ flex: 1, justifyContent: "flex-end", alignItems: "center", backgroundColor: color.scrim }}>
        <Pressable accessibilityLabel="Close" accessible={!!cancel} onPress={() => (cancel ? close(cancel.run) : undefined)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <Animated.View
          key={now.title}
          entering={FadeInDown.duration(240)}
          accessibilityViewIsModal
          accessibilityLiveRegion="assertive"
          style={{ width: "100%", maxWidth: widest.card + edge * 2, paddingHorizontal: edge, paddingBottom: insets.bottom + edge }}
        >
          <View style={{ padding: pad, paddingBottom: space.l, borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 0.5, borderColor: color.line }}>
            <Badge icon={ICON[tone]} at={56} ink={tone === "danger" ? color.red : tone === "warn" ? color.amber : color.greenText} />
            <T s="title2" accessibilityRole="header" style={{ marginTop: space.l }}>
              {now.title}
            </T>
            {now.text ? (
              <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
                {now.text}
              </T>
            ) : null}
            <View style={{ flexDirection: stack ? "column" : "row", gap: space.m, marginTop: space.xl, marginHorizontal: space.l - pad }}>
              {(stack ? [...now.ways.filter((w) => w.kind !== "cancel"), ...(cancel ? [cancel] : [])] : now.ways).map((w) => (
                <Button key={w.text} title={w.text} quiet={w.kind === "cancel"} danger={w.kind === "danger"} onPress={() => close(w.run)} style={stack ? undefined : { flex: 1 }} />
              ))}
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
