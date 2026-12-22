import * as React from "react";
import { AppState, Linking, Platform } from "react-native";
import { Camera as Cam } from "expo-camera";
import * as Location from "expo-location";
import { Bell, Camera, MapPin, type LucideIcon } from "lucide-react-native";
import { LIVE } from "@/data/live/on";
import { pushAllowed } from "@/data/live/push";
import { useStore } from "@/data/store";
import { gated } from "@/ui/gate";
import { Group, Page, Row } from "@/ui/page";
import { say } from "@/ui/say";
import { color } from "@/ui/tokens";

type Kind = "notifications" | "location" | "camera";
type State = "on" | "off" | "ask";

const WHAT: Record<Kind, [LucideIcon, string, string]> = {
  notifications: [Bell, "Notifications", "Charging, bookings and payments. No advertising."],
  location: [MapPin, "Location", "Chargers near you, only while the app is open."],
  camera: [Camera, "Camera", "Scan the code on a charger."],
};

async function read(): Promise<Record<Kind, State>> {
  const of = (p: { granted: boolean; canAskAgain?: boolean }): State => (p.granted ? "on" : p.canAskAgain === false ? "off" : "ask");
  const [n, l, c] = await Promise.all([
    LIVE ? pushAllowed().then((on) => ({ granted: on, canAskAgain: true })) : Promise.resolve({ granted: true }),
    Location.getForegroundPermissionsAsync(),
    Platform.OS === "web" ? Promise.resolve({ granted: false, canAskAgain: true }) : Cam.getCameraPermissionsAsync(),
  ]);
  return { notifications: of(n), location: of(l), camera: of(c) };
}

/** What the app may use on this phone, each with what it is for: on, or a press to turn it on. */
function Permissions() {
  const s = useStore();
  const [now, setNow] = React.useState<Record<Kind, State> | null>(null);
  const look = React.useCallback(() => void read().then(setNow, () => null), []);
  React.useEffect(() => {
    look();
    // back from the phone's settings: read again
    const sub = AppState.addEventListener("change", (a) => a === "active" && look());
    return () => sub.remove();
  }, [look]);

  const turnOn = async (k: Kind) => {
    if (now?.[k] === "off" || Platform.OS === "web") return void Linking.openSettings().catch(() => say("Turn it on in your phone's settings", "Settings, Apps, WayTara, Permissions."));
    if (k === "notifications") {
      const why = await s.allowNotices();
      if (why) say("Notifications are off", why);
    } else if (k === "location") await Location.requestForegroundPermissionsAsync();
    else await Cam.requestCameraPermissionsAsync();
    look();
  };

  return (
    <Page title="Permissions">
      <Group note="You can change these at any time in your phone's settings.">
        {(Object.keys(WHAT) as Kind[]).map((k) => {
          const [icon, title, sub] = WHAT[k];
          const st = now?.[k];
          return <Row key={k} icon={icon} title={title} sub={sub} value={st === "on" ? "On" : st ? "Turn on" : undefined} valueTint={st === "on" ? color.greenText : color.text} onPress={st && st !== "on" ? () => void turnOn(k) : undefined} />;
        })}
      </Group>
    </Page>
  );
}

export default gated(Permissions);
