import * as React from "react";
import { AppState, Platform, StyleSheet, View } from "react-native";
import * as Local from "expo-local-authentication";
import { Fingerprint, ScanFace } from "lucide-react-native";
import { keep, kept } from "@/data/live/keep";
import { useStore } from "@/data/store";
import { Button } from "@/ui/buttons";
import { Badge } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";
import { useUnlockName } from "@/ui/unlock";

// The app lock (phone app only): while signed in, the app asks for the fingerprint, the face or the phone's own code when it opens, and when it
// comes back after a few minutes away. The phone checks it and only says yes or no. On by default; the switch is in Profile.

const AWAY = 3 * 60_000;
export const LOCK_HERE = Platform.OS !== "web";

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
  const left = React.useRef(0);
  const active = LOCK_HERE && setting && s.signedIn && can === true;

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
    try {
      const r = await Local.authenticateAsync({ promptMessage: "Unlock WayTara", cancelLabel: "Cancel" });
      if (r.success) setLocked(false);
    } finally {
      asking.current = false;
    }
  }, []);
  const show = active && locked;
  React.useEffect(() => {
    if (show && AppState.currentState === "active") void ask();
  }, [show, ask]);

  if (!show) return null;
  const face = name === "Face ID" || name === "face";
  return (
    <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: "#000", alignItems: "center", justifyContent: "center", padding: pad }]}>
      <Badge icon={face ? ScanFace : Fingerprint} at={72} bg={color.green} />
      <T s="title2" center style={{ marginTop: space.l }}>
        WayTara is locked
      </T>
      <T s="subhead" c={color.text2} center style={{ marginTop: space.xs }}>
        {`Unlock it with your ${name}, so nobody else can charge or pay with your account.`}
      </T>
      <Button title="Unlock" onPress={() => void ask()} style={{ marginTop: space.xl, alignSelf: "stretch" }} />
    </View>
  );
}
