import * as React from "react";
import { AppState, Platform } from "react-native";
import { useIsFocused } from "expo-router";
import * as Location from "expo-location";
import type { Here } from "@/data/here";

const read = (p: Location.LocationObject): Here => ({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy ?? 100 });

export type Found = { here: Here } | { problem: "refused" | "off" | "none" };

/** Where the phone is now. Asks for the permission the first time; a position of the last minute is taken when the phone finds no new one in time. */
export async function locate(): Promise<Found> {
  try {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return { problem: "refused" };
    if (!(await Location.hasServicesEnabledAsync())) {
      // Android can switch it on from here; an iPhone only in Settings
      if (Platform.OS !== "android") return { problem: "off" };
      const on = await Location.enableNetworkProviderAsync().then(() => true, () => false);
      if (!on) return { problem: "off" };
    }
    const now = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null);
    const p = (await Promise.race([now, new Promise<null>((r) => setTimeout(() => r(null), 10_000))])) ?? (await Location.getLastKnownPositionAsync({ maxAge: 60_000 }).catch(() => null));
    return p ? { here: read(p) } : { problem: "none" };
  } catch {
    return { problem: "none" };
  }
}

/** Has the phone already allowed the location? Then there is nothing to explain before its question. Never asks. */
export async function allowed(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  return Location.getForegroundPermissionsAsync().then(
    (p) => p.granted,
    () => false,
  );
}

/** Follows the phone while the map is on the screen and the app is open, once the permission is there. Never asks for it. `again` starts it anew. */
export function useFollow(on: boolean, again: number, set: (h: Here | null) => void) {
  const focused = useIsFocused();
  const [active, setActive] = React.useState(true);
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (x) => setActive(x === "active"));
    return () => sub.remove();
  }, []);
  const run = on && focused && active;
  React.useEffect(() => {
    if (!run) return;
    let gone = false;
    let sub: Location.LocationSubscription | null = null;
    void (async () => {
      try {
        // refused in Settings meanwhile: the position is forgotten
        if (!(await Location.getForegroundPermissionsAsync()).granted) return gone ? undefined : set(null);
        // the phone's last position, if it is from the last 5 minutes, at once: the nearest charger shows without waiting for the GPS
        const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 200 }).catch(() => null);
        if (last && !gone) set(read(last));
        const w = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 8 }, (p) => !gone && set(read(p)), () => undefined);
        if (gone) w.remove();
        else sub = w;
      } catch {
        // no position is not an error here: the button says what is wrong
      }
    })();
    return () => {
      gone = true;
      sub?.remove();
    };
  }, [run, again, set]);
}
