import * as React from "react";
import { Dimensions, Keyboard, Platform, ScrollView, View, type KeyboardEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { Glass } from "./glass";
import { margin, radius, spring, widest } from "./tokens";

/** the space between the card and the top of the keyboard */
const GAP = 16;

/**
 * The one glass card of the flow. It stays on the screen while its content changes and grows or shrinks to fit the next step, the way iOS
 * sheets do, but never over `max`: what does not fit scrolls. `fill`: the step uses all of `max` (a list). The keyboard lifts it.
 */
export function MorphCard({ step, fill, max, bottom, onHeight, children }: { step: string; fill?: boolean; max: number; bottom: number; onHeight?: (h: number) => void; children: React.ReactNode }) {
  const height = useSharedValue(0);
  const lift = useSharedValue(0);
  const [kb, setKb] = React.useState(0);
  /** the height of what is in the card */
  const [inner, setInner] = React.useState(0);
  const set = (h: number) => {
    height.value = height.value === 0 ? h : withSpring(h, spring.move);
    onHeight?.(h);
  };

  const under = useSafeAreaInsets().bottom;
  React.useEffect(() => {
    if (Platform.OS === "web") return;
    const ios = Platform.OS === "ios";
    // how much of the screen the keyboard covers, from the bottom edge. Android leaves the strip under the keyboard (the navigation bar) out
    // of its height, so its top edge on the screen counts too, whichever is higher.
    const covered = (e: KeyboardEvent) => (ios ? e.endCoordinates.height : Math.max(e.endCoordinates.height + under, Dimensions.get("window").height - e.endCoordinates.screenY));
    const up = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) => {
      const h = covered(e);
      setKb(h);
      lift.value = withSpring(Math.max(0, h + GAP - bottom), spring.move);
    });
    const down = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => {
      setKb(0);
      lift.value = withSpring(0, spring.move);
    });
    return () => {
      up.remove();
      down.remove();
    };
  }, [bottom, lift, under]);

  // the keyboard takes room away
  const room = max - (kb ? kb + GAP - bottom : 0);
  const want = fill ? room : Math.min(inner, room);
  React.useEffect(() => {
    if (want) set(want);
    // set only touches shared values and the callback
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want]);

  const box = useAnimatedStyle(() => ({ height: height.value, transform: [{ translateY: -lift.value }] }));
  return (
    <Animated.View pointerEvents="box-none" style={[{ position: "absolute", left: margin, right: margin, bottom, alignItems: "center" }, box]}>
      <Glass radius={radius.card} style={{ flex: 1, width: "100%", maxWidth: widest.card }}>
        <Animated.View key={step} entering={FadeIn.delay(90).duration(260)} exiting={FadeOut.duration(120)} style={{ position: "absolute", left: 0, right: 0, top: 0, height: fill ? room : Math.min(inner || room, room) }}>
          {fill ? (
            <View style={{ flex: 1 }}>{children}</View>
          ) : (
            <ScrollView scrollEnabled={inner > room} bounces={false} showsVerticalScrollIndicator={inner > room} indicatorStyle="white" keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
              <View onLayout={(e) => setInner(Math.ceil(e.nativeEvent.layout.height))}>{children}</View>
            </ScrollView>
          )}
        </Animated.View>
      </Glass>
    </Animated.View>
  );
}
