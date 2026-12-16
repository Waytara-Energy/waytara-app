import * as React from "react";
import { Linking, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import { ArrowLeft, Camera, CameraOff, Flashlight, FlashlightOff, Hash, ScanQrCode } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CHARGERS } from "@/data/chargers";
import { readScan, SCAN_TEXT } from "@/data/scan";
import { useStore } from "@/data/store";
import { Button, Circle, Link } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Glass } from "@/ui/glass";
import { haptic } from "@/ui/haptics";
import { Group, Page, Row } from "@/ui/page";
import { Badge } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, margin, pad, radius, space } from "@/ui/tokens";

/** Standing at a charger: scan its sticker, or type the number under the code, and charge there. */
export default function Scan() {
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const s = useStore();
  const [may, ask] = useCameraPermissions();
  const [typing, setTyping] = React.useState(false);
  const [text, setText] = React.useState("");
  const [bad, setBad] = React.useState<"unknown" | "other" | null>(null);
  const [light, setLight] = React.useState(false);
  // the camera reports the same code many times a second
  const last = React.useRef("");

  const take = (code: string) => {
    if (last.current === code) return;
    last.current = code;
    const r = readScan(code);
    if (r.kind !== "charger") {
      haptic.bad();
      setBad(r.kind);
      return;
    }
    haptic.good();
    s.setAsk({ charger: r.c.id, charge: true });
    router.back();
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
            {bad ? SCAN_TEXT.unknown : "It is printed under the QR code on the charger."}
          </T>
          <Button title="Open this charger" disabled={text.length < 4} onPress={() => take(text)} />
          <Link
            title="Scan the code instead"
            onPress={() => {
              setTyping(false);
              setBad(null);
            }}
          />
        </View>
        {__DEV__ ? (
          <Group title="Test numbers" note="Only here while we design.">
            {CHARGERS.map((c) => (
              <Row key={c.id} title={c.code} value={c.site} onPress={() => take(c.code)} />
            ))}
          </Group>
        ) : null}
      </Page>
    );

  if (!may?.granted) {
    const refused = !!may && !may.canAskAgain;
    return (
      <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: Math.max(inset.top, margin), paddingHorizontal: margin, paddingBottom: Math.max(inset.bottom, margin) }}>
        <Circle icon={ArrowLeft} label="Back" onPress={() => router.back()} inCard />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: pad }}>
          <Badge icon={refused ? CameraOff : ScanQrCode} at={72} bg={refused ? color.fill : color.green} />
          <T s="title2" center style={{ marginTop: pad }}>
            {refused ? "The camera is off" : "Scan the charger"}
          </T>
          <T s="subhead" c={color.text2} center style={{ marginTop: space.s }}>
            {refused ? "Turn it on for this app in Settings, or type the number that is printed under the code." : "The code on the charger opens it here at once. Your phone asks next if the app may use the camera. We take no pictures."}
          </T>
        </View>
        {refused && Platform.OS !== "web" ? <Button title="Open Settings" icon={Camera} onPress={() => void Linking.openSettings()} /> : <Button title="Continue" onPress={() => void ask()} />}
        <View style={{ height: space.xs }} />
        <Link title="Type the number" onPress={() => setTyping(true)} />
      </View>
    );
  }

  const at = Math.min(264, width - 96);
  const left = (width - at) / 2;
  const top = Math.max(inset.top + 96, (height - at) / 2 - 72);
  const dim = { position: "absolute", backgroundColor: "rgba(0,0,0,0.55)" } as const;
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={light} barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={(e) => take(e.data)} />
      {/* darker around the place for the code */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[dim, { top: 0, left: 0, right: 0, height: top }]} />
        <View style={[dim, { top: top + at, left: 0, right: 0, bottom: 0 }]} />
        <View style={[dim, { top, left: 0, width: left, height: at }]} />
        <View style={[dim, { top, right: 0, width: left, height: at }]} />
        <View style={{ position: "absolute", top: top - 3, left: left - 3, width: at + 6, height: at + 6, borderWidth: 3, borderRadius: 4, borderColor: bad ? color.amber : color.greenText }} />
      </View>
      <View style={{ position: "absolute", top: Math.max(inset.top, margin), left: margin, right: margin, flexDirection: "row", alignItems: "center", gap: space.m }}>
        <Circle icon={ArrowLeft} label="Back" onPress={() => router.back()} />
        <T s="title2" accessibilityRole="header" style={{ flex: 1 }}>
          Scan the charger
        </T>
        <Circle icon={light ? FlashlightOff : Flashlight} label={light ? "Light off" : "Light on"} on={light} onPress={() => setLight(!light)} />
      </View>
      <Glass radius={radius.card} style={{ position: "absolute", left: margin, right: margin, bottom: margin, padding: pad, paddingBottom: space.l }}>
        <T s="subhead" accessibilityLiveRegion="polite" center c={bad ? color.amber : color.text}>
          {bad ? SCAN_TEXT[bad] : "Hold the code on the charger inside the frame."}
        </T>
        <Button title="Type the number" quiet onPress={() => setTyping(true)} style={{ marginTop: space.l, marginHorizontal: space.l - pad }} />
      </Glass>
    </View>
  );
}
