import * as React from "react";
import { Linking, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import { CameraView, scanFromURLAsync, useCameraPermissions } from "expo-camera";
import { launchImageLibraryAsync } from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { ArrowLeft, Camera, CameraOff, Flashlight, FlashlightOff, Hash, Images, Nfc, PlugZap, ScanQrCode, SmartphoneNfc, ToggleRight, type LucideIcon } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CHARGERS } from "@/data/chargers";
import { LIVE } from "@/data/live/on";
import { readCode, SCAN_TEXT } from "@/data/scan";
import { useStore } from "@/data/store";
import { readerFromHere } from "@/data/live/reader";
import { goBack } from "@/ui/back";
import { Button, Circle, Link, Press } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Glass } from "@/ui/glass";
import { haptic } from "@/ui/haptics";
import { Group, Page, Row } from "@/ui/page";
import { Badge } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, edge, margin, pad, radius, space, widest } from "@/ui/tokens";

if (LIVE) readerFromHere();
const WEB = Platform.OS === "web";

/** Standing at a charger: scan its sticker or the code of the site, choose a picture of it, or type the number under the code, and charge there. */
export default function Scan() {
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const s = useStore();
  const [may, ask] = useCameraPermissions();
  const [typing, setTyping] = React.useState(false);
  const [text, setText] = React.useState("");
  const [bad, setBad] = React.useState<keyof typeof SCAN_TEXT | null>(null);
  const [light, setLight] = React.useState(false);
  // the height of the tap steps card, so the frame and buttons sit in the middle of what is left above it
  const [cardH, setCardH] = React.useState(0);
  // the camera reports the same code many times a second
  const last = React.useRef("");

  const fail = (why: keyof typeof SCAN_TEXT) => {
    haptic.bad();
    setBad(why);
  };
  const take = async (code: string) => {
    if (last.current === code) return;
    last.current = code;
    const r = await s.scan(code);
    // a private charger this number is not on the list of: say so, and offer to ask the owner
    if (r.kind === "private") {
      haptic.good();
      s.setAsk({ private: r.id });
      return goBack(router);
    }
    if (r.kind !== "charger" && r.kind !== "site") return fail(r.kind);
    haptic.good();
    // a site with several chargers: which one is it?
    if (r.kind === "site" && r.list.length > 1) return router.replace(`/s/${r.list[0].id}`);
    s.setAsk({ charger: r.kind === "site" ? r.list[0].id : r.c.id, charge: true });
    goBack(router);
  };
  /** A picture with the code in it. The phone hands over only the picture that was chosen. */
  const upload = async () => {
    const p = await launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    if (p.canceled) return;
    setBad(null);
    last.current = "";
    const found = await scanFromURLAsync(p.assets[0].uri, ["qr"]).catch(() => []);
    // a screenshot can hold several codes: ours first
    const ours = found.find((x) => readCode(x.data)) ?? found[0];
    if (ours) void take(ours.data);
    else fail("none");
  };

  if (typing)
    return (
      <Page title="Number on the charger">
        <View style={{ gap: space.m }}>
          <Field
            label="Number on the charger"
            icon={Hash}
            placeholder="1001"
            value={text}
            onChangeText={(v) => {
              setText(v.replace(/\D/g, ""));
              setBad(null);
              last.current = "";
            }}
            keyboardType="number-pad"
            maxLength={8}
            autoFocus
          />
          <T s="footnote" accessibilityLiveRegion="polite" c={bad ? color.red : color.text2} style={{ marginHorizontal: space.l }}>
            {bad ? SCAN_TEXT[bad] : "It is printed under the QR code on the charger."}
          </T>
          <Button title="Open this charger" disabled={text.length < 4} onPress={() => void take(text)} />
          <Link
            title="Scan the code instead"
            onPress={() => {
              setTyping(false);
              setBad(null);
            }}
          />
        </View>
        {__DEV__ && !LIVE ? (
          <Group title="Test numbers" note="Only here while we design.">
            {CHARGERS.map((c) => (
              <Row key={c.id} title={c.code} value={c.site} onPress={() => void take(c.code)} />
            ))}
          </Group>
        ) : null}
      </Page>
    );

  if (!may?.granted) {
    const refused = !!may && !may.canAskAgain;
    return (
      <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: Math.max(inset.top, margin), paddingHorizontal: margin, paddingBottom: Math.max(inset.bottom, margin) }}>
        <Circle icon={ArrowLeft} label="Back" onPress={() => goBack(router)} inCard />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: pad }}>
          <Badge icon={refused ? CameraOff : ScanQrCode} at={72} bg={refused ? color.fill : color.green} />
          <T s="title2" center style={{ marginTop: pad }}>
            {refused ? "The camera is off" : "Scan the charger"}
          </T>
          <T s="subhead" c={color.text2} center style={{ marginTop: space.s }}>
            {refused ? `Turn it on for this ${WEB ? "site in your browser's settings" : "app in Settings"}, or type the number that is printed under the code.` : `The code on the charger opens it here at once. Your ${WEB ? "browser asks next if this site" : "phone asks next if the app"} may use the camera. We take no pictures.`}
          </T>
        </View>
        {refused && Platform.OS !== "web" ? <Button title="Open Settings" icon={Camera} onPress={() => void Linking.openSettings()} /> : <Button title="Continue" onPress={() => void ask()} />}
        <View style={{ flexDirection: "row", justifyContent: "center", gap: space.l, marginTop: space.xs }}>
          <Link title="Upload a picture" onPress={() => void upload()} />
          <Link title="Type the number" onPress={() => setTyping(true)} />
        </View>
        {bad ? (
          <T s="footnote" c={color.amber} center accessibilityLiveRegion="polite">
            {SCAN_TEXT[bad]}
          </T>
        ) : null}
      </View>
    );
  }

  const at = Math.min(248, width - 120);
  // the frame sits higher; the three buttons and the tap steps go under it
  const top = Math.max(inset.top, margin) + 64 + Math.max(0, (height - 760) / 4);
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={light} barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={(e) => void take(e.data)} />
      {/* the camera fills the screen; only the edges are darker, for the buttons */}
      <LinearGradient pointerEvents="none" colors={["rgba(0,0,0,0.65)", "rgba(0,0,0,0)"]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: inset.top + 120 }} />
      <LinearGradient pointerEvents="none" colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.85)"]} style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: height - top - at }} />
      <View style={{ position: "absolute", top: Math.max(inset.top, margin) + 56, bottom: (TAP_STEPS ? cardH + Math.max(inset.bottom + space.xs, edge) : inset.bottom) + space.m, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}>
        <View pointerEvents="none" accessibilityLabel="Hold the QR code on the charger inside the frame">
          <Frame at={at} tint={bad ? color.amber : "#FFFFFF"} />
        </View>
        {bad ? (
          <View accessibilityLiveRegion="polite" style={{ marginTop: space.l, maxWidth: 300, paddingHorizontal: space.l, paddingVertical: space.s, borderRadius: 18, borderCurve: "continuous", backgroundColor: "rgba(0,0,0,0.5)" }}>
            <T s="subhead" center c={color.amber}>
              {SCAN_TEXT[bad]}
            </T>
          </View>
        ) : null}
        <View style={{ marginTop: bad ? space.l : space.xl, flexDirection: "row", justifyContent: "center", gap: space.xl }}>
          <Way icon={light ? FlashlightOff : Flashlight} title={light ? "Light off" : "Light"} label={light ? "Light off" : "Light on"} on={light} onPress={() => setLight(!light)} />
          <Way icon={Images} title="Upload" label="Upload a picture of the code" onPress={() => void upload()} />
          <Way icon={Hash} title="Number" label="Type the number on the charger" onPress={() => setTyping(true)} />
        </View>
      </View>
      {TAP_STEPS ? <TapSteps bottom={Math.max(inset.bottom + space.xs, edge)} onHeight={setCardH} onOpen={() => router.push("/tap")} /> : null}
      <View style={{ position: "absolute", top: Math.max(inset.top, margin), left: margin }}>
        <Circle icon={ArrowLeft} label="Back" onPress={() => goBack(router)} />
      </View>
    </View>
  );
}

/** Tap to charge is not in the store app yet (no NFC reading): the steps show only in test builds, like its row in Profile. */
const TAP_STEPS = !LIVE || __DEV__;

/** Three short steps for charging by holding the phone to the charger, under the scanner's buttons: an icon, a bold line and a quiet one under it. */
function TapSteps({ onOpen, bottom, onHeight }: { onOpen: () => void; /** the same gap under it as under the home screen's card */ bottom: number; onHeight: (h: number) => void }) {
  const steps: [LucideIcon, string, string][] = [
    // the same steps as on the Tap to charge page
    [ToggleRight, "Turn it on", "Once, with the button below or in Profile."],
    [PlugZap, "Plug in your car", "Put the charger's plug in your car first."],
    [Nfc, "Tap and confirm", "Hold the top of your phone to the WayTara sign on the charger, then confirm with your fingerprint."],
  ];
  return (
    // the home screen's bottom card: the same glass, corners, side and bottom gaps and padding
    <View onLayout={(e) => onHeight(Math.ceil(e.nativeEvent.layout.height))} style={{ position: "absolute", left: edge, right: edge, bottom, alignItems: "center" }}>
      <Glass radius={radius.card} style={{ width: "100%", maxWidth: widest.card }}>
        <View style={{ padding: pad, paddingBottom: space.l, gap: space.l }}>
        {steps.map(([Icon, title, sub], i) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: space.m }}>
            <View style={{ paddingTop: 2 }}>
              <Icon size={20} strokeWidth={1.75} color={color.text} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T s="subhead" style={{ fontFamily: "Poppins_600SemiBold" }}>
                {title}
              </T>
              <T s="footnote" c={color.text2}>
                {sub}
              </T>
            </View>
          </View>
        ))}
        <Button title="Turn on Tap to charge" icon={SmartphoneNfc} quiet onPress={onOpen} />
        </View>
      </Glass>
    </View>
  );
}

/** A round glass button with its name under it. */
function Way({ icon: Icon, title, label, on, onPress }: { icon: LucideIcon; title: string; label: string; on?: boolean; onPress: () => void }) {
  return (
    <Press label={label} onPress={onPress}>
      <View style={{ width: 76, alignItems: "center", gap: space.s }}>
        <Glass radius={30} interactive style={[{ width: 60, height: 60, alignItems: "center", justifyContent: "center" }, on && { backgroundColor: "rgba(255,255,255,0.9)" }]}>
          <View>
            <Icon size={24} strokeWidth={1.75} color={on ? "#000" : color.text} />
          </View>
        </Glass>
        <T s="footnote" maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_500Medium" }}>
          {title}
        </T>
      </View>
    </Press>
  );
}

/** Four round corners, and a line of light that goes up and down between them. */
function Frame({ at, tint }: { at: number; tint: string }) {
  const y = useSharedValue(0);
  const still = useReducedMotion();
  React.useEffect(() => {
    if (!still) y.value = withRepeat(withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [y, still]);
  const line = useAnimatedStyle(() => ({ transform: [{ translateY: 18 + y.value * (at - 38) }] }));
  const corner = { position: "absolute", width: 52, height: 52, borderColor: tint } as const;
  const w = 5;
  const r = 26;
  return (
    <View style={{ width: at, height: at }}>
      <View style={[corner, { top: 0, left: 0, borderTopWidth: w, borderLeftWidth: w, borderTopLeftRadius: r }]} />
      <View style={[corner, { top: 0, right: 0, borderTopWidth: w, borderRightWidth: w, borderTopRightRadius: r }]} />
      <View style={[corner, { bottom: 0, left: 0, borderBottomWidth: w, borderLeftWidth: w, borderBottomLeftRadius: r }]} />
      <View style={[corner, { bottom: 0, right: 0, borderBottomWidth: w, borderRightWidth: w, borderBottomRightRadius: r }]} />
      <Animated.View style={[{ position: "absolute", left: 18, right: 18, height: 2, borderRadius: 1, backgroundColor: color.greenText, boxShadow: "0px 0px 14px 3px rgba(74,222,128,0.7)" }, line]} />
    </View>
  );
}
