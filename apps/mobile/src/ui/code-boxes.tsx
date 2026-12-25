import * as React from "react";
import { Pressable, TextInput, View } from "react-native";
import Animated, { FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { haptic } from "./haptics";
import { T } from "./text";
import { color, radius, space } from "./tokens";

/**
 * A code that was sent to a new number or e-mail: six boxes, checked as soon as the sixth digit is in, a shake when it is wrong, and one quiet
 * line under it: where it went, Resend (after 30 s) and Cancel. The same boxes as at sign-in.
 * `check`: what is wrong, or null; `resend`: what is wrong, or null.
 */
export function CodeBoxes({ to, check, resend, onCancel, onDone }: { to: string; check: (code: string) => Promise<string | null>; resend: () => Promise<string | null>; onCancel: () => void; onDone: () => void }) {
  const [code, setCode] = React.useState("");
  const [bad, setBad] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [wait, setWait] = React.useState(30);
  const input = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const x = useSharedValue(0);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  React.useEffect(() => {
    const t = setTimeout(() => input.current?.focus(), 250);
    const w = setInterval(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => {
      clearTimeout(t);
      clearInterval(w);
    };
  }, []);

  const type = async (v: string) => {
    if (busy) return;
    const d = v.replace(/\D/g, "").slice(0, 6);
    setBad("");
    setCode(d);
    if (d.length < 6) return;
    setBusy(true);
    const e = await check(d);
    setBusy(false);
    if (e === null) {
      haptic.good();
      return onDone();
    }
    haptic.bad();
    setBad(e);
    setCode("");
    x.value = withSequence(...[-9, 8, -6, 4, 0].map((to) => withTiming(to, { duration: 55 })));
  };
  const again = async () => {
    setBad("");
    const e = await resend();
    if (e) return setBad(e);
    setWait(30);
    setCode("");
    input.current?.focus();
  };

  return (
    <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOut.duration(150)} style={{ gap: space.s }}>
      <Pressable accessible={false} onPress={() => input.current?.focus()}>
        <Animated.View style={[{ flexDirection: "row", gap: space.s }, shake]}>
          {Array.from({ length: 6 }, (_, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: 52,
                borderRadius: radius.inner,
                borderCurve: "continuous",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: color.fill,
                borderWidth: 1,
                borderColor: bad ? color.red : i === code.length && !busy ? color.greenText : "transparent",
              }}
            >
              <T s="title3" maxFontSizeMultiplier={1.2}>
                {code[i] ?? ""}
              </T>
            </View>
          ))}
        </Animated.View>
        {/* the field that really takes the typing: the phone can fill in the code from the SMS */}
        <TextInput
          ref={input}
          accessibilityLabel={`Code sent to ${to}, 6 digits`}
          value={code}
          onChangeText={(v) => void type(v)}
          keyboardType="number-pad"
          keyboardAppearance="dark"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={6}
          caretHidden
          style={[{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity: 0.011, fontSize: 16 }, { outlineStyle: "none" } as object]}
        />
      </Pressable>
      <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: space.l, minHeight: 32 }}>
        <T s="footnote" c={bad ? color.red : color.text3} style={{ flex: 1 }} numberOfLines={2}>
          {bad || (busy ? "Checking…" : `Sent to ${to}`)}
        </T>
        <Pressable accessibilityRole="button" accessibilityLabel={wait ? `Send a new code in ${wait} seconds` : "Send a new code"} disabled={wait > 0 || busy} onPress={() => void again()} hitSlop={8}>
          <T s="footnote" c={wait ? color.text3 : color.greenText} style={{ fontFamily: "Poppins_600SemiBold", fontVariant: ["tabular-nums"] }}>
            {wait ? `Resend in ${wait}s` : "Resend"}
          </T>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} hitSlop={8}>
          <T s="footnote" c={color.text2} style={{ fontFamily: "Poppins_600SemiBold" }}>
            Cancel
          </T>
        </Pressable>
      </View>
    </Animated.View>
  );
}
