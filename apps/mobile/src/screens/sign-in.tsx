import * as React from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { ArrowLeft } from "lucide-react-native";
import { Button, Circle, Link } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/haptics";
import { emailHints, emailOk, nameOk } from "@/data/person";
import { Chip } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";

export const phoneText = (d: string) => (d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d);

export function PhoneStep({ phone, setPhone, onNext, onDoc }: { phone: string; setPhone: (v: string) => void; /** sends the code; what went wrong, or null */ onNext: () => Promise<string | null>; onDoc: (doc: "terms" | "privacy") => void }) {
  const [busy, setBusy] = React.useState(false);
  const [wrong, setWrong] = React.useState("");
  const ok = /^[6-9]\d{9}$/.test(phone) && !busy;
  const next = async () => {
    setBusy(true);
    setWrong("");
    const e = await onNext();
    setBusy(false);
    if (!e) return;
    haptic.bad();
    setWrong(e);
  };
  return (
    <View style={{ padding: pad }}>
      <T s="title2">Sign in</T>
      <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
        Enter your mobile number. We send a code by SMS.
      </T>
      <View style={{ height: space.xl }} />
      <Field
        label="Mobile number"
        lead="+91"
        placeholder="Mobile number"
        value={phoneText(phone)}
        // a pasted "+91 98..." keeps its last ten digits
        onChangeText={(v) => setPhone(v.replace(/\D/g, "").slice(-10))}
        keyboardType="number-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        submitBehavior="submit"
        onSubmitEditing={() => ok && void next()}
      />
      <Button title={busy ? "Sending the code" : "Get the code"} onPress={() => void next()} disabled={!ok} style={{ marginTop: space.m }} />
      {wrong ? (
        <T s="footnote" c={color.red} center accessibilityLiveRegion="assertive" style={{ marginTop: space.m }}>
          {wrong}
        </T>
      ) : null}
      <T s="footnote" c={color.text2} center style={{ marginTop: space.m }}>
        By signing in you agree to the{" "}
        <T s="footnote" c={color.greenText} accessibilityRole="link" onPress={() => onDoc("terms")}>
          terms of use
        </T>{" "}
        and the{" "}
        <T s="footnote" c={color.greenText} accessibilityRole="link" onPress={() => onDoc("privacy")}>
          privacy notice
        </T>
        .
      </T>
    </View>
  );
}

/** `check`: what is wrong with the code, or null; `again` sends a new one. */
export function CodeStep({ phone, check, again: resend, onBack, onDone }: { phone: string; check: (code: string) => Promise<string | null>; again: () => Promise<string | null>; onBack: () => void; onDone: () => void }) {
  const [code, setCode] = React.useState("");
  const [bad, setBad] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [wait, setWait] = React.useState(30);
  const input = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const x = useSharedValue(0);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  React.useEffect(() => {
    input.current?.focus(); // at once, so the phone's keyboard stays up
    // a browser refuses while the step is still hidden before its fade: ask again when the card has settled
    const again = setTimeout(() => {
      if (!input.current?.isFocused()) input.current?.focus();
    }, 400);
    const t = setInterval(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => {
      clearTimeout(again);
      clearInterval(t);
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
      setTimeout(onDone, 250);
    } else {
      haptic.bad();
      setBad(e);
      setCode("");
      x.value = withSequence(...[-9, 8, -6, 4, 0].map((to) => withTiming(to, { duration: 55 })));
    }
  };

  return (
    <View style={{ padding: pad, paddingBottom: space.m }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <Circle icon={ArrowLeft} label="Change the number" onPress={onBack} inCard />
        <View style={{ flex: 1 }}>
          <T s="title2">Enter the code</T>
          <T s="footnote" c={color.text2}>
            Sent to +91 {phoneText(phone)}
          </T>
        </View>
      </View>
      <Pressable accessible={false} onPress={() => input.current?.focus()} style={{ marginTop: space.xl }}>
        <Animated.View style={[{ flexDirection: "row", gap: space.s }, shake]}>
          {Array.from({ length: 6 }, (_, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: 56,
                borderRadius: radius.inner,
                borderCurve: "continuous",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: color.fill,
                borderWidth: 1,
                borderColor: bad ? color.red : i === code.length ? color.greenText : "transparent",
              }}
            >
              <T s="title2" maxFontSizeMultiplier={1.2}>
                {code[i] ?? ""}
              </T>
            </View>
          ))}
        </Animated.View>
        {/* the field that really takes the typing: the phone can fill in the code from the SMS */}
        <TextInput
          ref={input}
          accessibilityLabel="Code from the SMS, 6 digits"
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
      <View accessibilityLiveRegion="polite" style={{ minHeight: 18, marginTop: space.m }}>
        {bad ? (
          <T s="footnote" c={color.red}>
            {bad}
          </T>
        ) : busy ? (
          <T s="footnote" c={color.text2}>
            Checking the code
          </T>
        ) : null}
      </View>
      <Link
        title={wait ? `Send a new code in ${wait} s` : "Send a new code"}
        disabled={wait > 0}
        onPress={() => {
          setWait(30);
          setBad("");
          void resend().then((e) => e && setBad(e));
        }}
      />
    </View>
  );
}

export function YouStep({ was, busy, onNext }: { /** what is known already */ was: { name: string; email: string }; busy?: boolean; onNext: (name: string, email: string) => void }) {
  const [name, setName] = React.useState(was.name);
  const [email, setEmail] = React.useState(was.email);
  const mail = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const ok = nameOk(name) && emailOk(email) && !busy;
  const hints = emailHints(email);
  const next = () => onNext(name.trim(), email.trim());
  return (
    <View style={{ padding: pad }}>
      <T s="title2">Your details</T>
      <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
        For your invoices and updates about your charges.
      </T>
      <View style={{ gap: space.m, marginTop: space.xl }}>
        <Field label="Name" placeholder="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" autoCapitalize="words" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => mail.current?.focus()} />
        <Field ref={mail} label="Email" placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} returnKeyType="done" onSubmitEditing={() => ok && next()} />
        {hints.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginHorizontal: -pad }} contentContainerStyle={{ gap: space.s, paddingHorizontal: pad }}>
            {hints.map((h) => (
              <Chip key={h} title={h} label={`Use ${h}`} onPress={() => setEmail(h)} />
            ))}
          </ScrollView>
        ) : null}
        <Button title={busy ? "Saving" : "Continue"} onPress={next} disabled={!ok} />
      </View>
    </View>
  );
}
