import * as React from "react";
import { Platform } from "react-native";
import * as Location from "expo-location";

/** The way from one place to another, in degrees from north (0 north, 90 east). */
export function bearing(from: { lat: number; lng: number }, to: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const y = Math.sin((to.lng - from.lng) * r) * Math.cos(to.lat * r);
  const x = Math.cos(from.lat * r) * Math.sin(to.lat * r) - Math.sin(from.lat * r) * Math.cos(to.lat * r) * Math.cos((to.lng - from.lng) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
/** "NE" for 45 degrees. */
export const compass = (deg: number) => POINTS[Math.round(deg / 45) % 8];

/**
 * Where the top of the phone points, in degrees from north, while the screen is shown; null where the phone cannot tell (the browser, no compass,
 * no location permission). It changes only by 5 degrees or more, so the screen is not drawn again for every small shake.
 */
export function useHeading(on: boolean) {
  const [deg, setDeg] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!on || Platform.OS === "web") return;
    let sub: Location.LocationSubscription | null = null;
    let gone = false;
    let last = -999;
    void Location.getForegroundPermissionsAsync()
      .then((p) => (p.granted && !gone ? Location.watchHeadingAsync((h) => {
        const d = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
        if (!Number.isFinite(d) || Math.abs((((d - last) % 360) + 540) % 360 - 180) < 5) return;
        last = d;
        setDeg(d);
      }) : null))
      .then((s) => {
        if (gone) s?.remove();
        else sub = s;
      })
      .catch(() => {});
    return () => {
      gone = true;
      sub?.remove();
    };
  }, [on]);
  return deg;
}
