import * as React from "react";
import { AppState, Image, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Local from "expo-local-authentication";
import { Fingerprint, ScanFace } from "lucide-react-native";
import { keep, kept } from "@/data/live/keep";
import { useStore } from "@/data/store";
import { Button } from "@/ui/buttons";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";
import { SERVER } from "@/data/live/on";
import { hasKeptSignIn } from "@/data/server/client";
import { splashReady } from "@/ui/splash";
import { useUnlockName } from "@/ui/unlock";

// The app lock (phone app only): while signed in, the app asks for the fingerprint, the face or the phone's own code when it opens, and when it
// comes back after a few minutes away. The phone checks it and only says yes or no. On by default; the switch is in Profile.

const AWAY = 3 * 60_000;
// off in the test (development) build while the app is being tried out; on in every store build
export const LOCK_HERE = Platform.OS !== "web" && !__DEV__;

let on = LOCK_HERE && kept("lock", true);
const listeners = new Set<(x: boolean) => void>();
/** The Profile switch: is the lock on? */
export function useLockSetting(): [boolean, (x: boolean) => void] {
  const [x, setX] = React.useState(on);
  React.useEffect(() => {
    listeners.add(setX);
    return () => void listeners.delete(setX);
  }, []);
  const set = React.useCallback((to: boolean) => {
    on = to;
    keep("lock", to);
    listeners.forEach((l) => l(to));
  }, []);
  return [x, set];
}

/** Does the phone have a fingerprint, a face or a code at all? Without one there is nothing to ask. */
export const phoneHasLock = () =>
  Local.getEnrolledLevelAsync().then(
    (l) => l !== Local.SecurityLevel.NONE,
    () => false,
  );

/** Over the whole app while it is locked. */
export function AppLock() {
  const s = useStore();
  const [setting] = useLockSetting();
  const name = useUnlockName();
  const [locked, setLocked] = React.useState(true);
  const [can, setCan] = React.useState<boolean | null>(null);
  const asking = React.useRef(false);
  const [waiting, setWaiting] = React.useState(false);
  const { bottom } = useSafeAreaInsets();
  const left = React.useRef(0);
  // a sign-in kept on the phone is known at once; the driver's own data comes later from the server, and the lock does not wait for it
  const [saved, setSaved] = React.useState<boolean | null>(SERVER ? null : false);
  React.useEffect(() => {
    if (SERVER && LOCK_HERE) void hasKeptSignIn().then(setSaved);
  }, []);
  const signed = s.signKnown ? s.signedIn : s.signedIn || saved === true;
  const active = LOCK_HERE && setting && signed && can === true;
  // nothing to ask (no lock here, switched off, signed out, or a phone without a lock): the splash can go
  const nothing = !LOCK_HERE || !setting || can === false || (s.signKnown ? !s.signedIn : saved === false && !s.signedIn);
  React.useEffect(() => {
    if (nothing) splashReady("lock");
  }, [nothing]);

  React.useEffect(() => {
    if (LOCK_HERE) void phoneHasLock().then(setCan);
  }, []);
  React.useEffect(() => {
    if (!LOCK_HERE) return;
    const sub = AppState.addEventListener("change", (x) => {
      if (x === "background") left.current = Date.now();
      if (x === "active" && left.current && Date.now() - left.current > AWAY) setLocked(true);
      if (x === "active") void phoneHasLock().then(setCan);
    });
    return () => sub.remove();
  }, []);

  const ask = React.useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setWaiting(true);
    try {
      const r = await Local.authenticateAsync({ promptMessage: "Unlock WayTara", cancelLabel: "Cancel" });
      if (r.success) setLocked(false);
    } finally {
      asking.current = false;
      setWaiting(false);
      // asked over the splash; yes or no, the app is shown now (locked, with its Unlock button, after a no)
      splashReady("lock");
    }
  }, []);
  const show = active && locked;
  React.useEffect(() => {
    if (show && AppState.currentState === "active") void ask();
  }, [show, ask]);

  if (!show) return null;
  // the same picture as the splash screen, so the fingerprint or face is asked over it; the button only after a no
  return (
    <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: color.bg, alignItems: "center", justifyContent: "center" }]}>
      <Image source={require("../../assets/splash.png")} resizeMode="contain" accessibilityLabel="WayTara" style={{ width: 240, height: 240 }} />
      {waiting ? null : (
        <View style={{ position: "absolute", left: pad, right: pad, bottom: bottom + pad, alignItems: "center" }}>
          <T s="subhead" c={color.text2} center style={{ marginBottom: space.l }}>
            {`WayTara is locked. Unlock it with your ${name}.`}
          </T>
          <Button title="Unlock" icon={name === "Face ID" || name === "face" ? ScanFace : Fingerprint} onPress={() => void ask()} style={{ alignSelf: "stretch" }} />
        </View>
      )}
    </View>
  );
}
