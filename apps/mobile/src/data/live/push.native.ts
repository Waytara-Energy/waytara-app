import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { kept, keep } from "./keep";
import { call } from "./api";
import { LIVE_TASK } from "../../live-task";

// Notifications on the phone: Expo's push service hands them to Google (Android, through Firebase) or Apple. The server sends the messages
// (supabase/migrations/…_push.sql); this asks the phone, and tells the server where to send them.

export const canPush = () => true;
export const worker = () => Promise.resolve(null);

const GROUPS: [string, string, Notifications.AndroidImportance, string][] = [
  ["charging", "Charging", Notifications.AndroidImportance.HIGH, "Started, finished, or stopped by a problem."],
  ["bookings", "Bookings", Notifications.AndroidImportance.HIGH, "Reminders and changes to your bookings."],
  ["money", "Payments and refunds", Notifications.AndroidImportance.DEFAULT, "Money received, refunds on their way."],
  ["general", "Other", Notifications.AndroidImportance.DEFAULT, "Answers to your reports, access to chargers, your team."],
];
async function groups() {
  if (Platform.OS !== "android") return;
  for (const [id, name, importance, description] of GROUPS)
    await Notifications.setNotificationChannelAsync(id, { name, importance, description, lightColor: "#22C55E" });
}

// shown while the app is open as well
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export async function pushAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

const projectId = () => (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;

async function register(): Promise<boolean> {
  await groups();
  const token = (await Notifications.getExpoPushTokenAsync({ projectId: projectId() })).data;
  const r = await call("push", { token, platform: Platform.OS });
  if (!r.ok) return false;
  keep("push-token", token);
  // the live charging card is updated by silent pushes, also while the app is closed
  await Notifications.registerTaskAsync(LIVE_TASK).catch(() => null);
  return true;
}

/** Asks the phone and tells the server where to send them; why not, or null. */
export async function pushOn(): Promise<string | null> {
  try {
    const p = await Notifications.requestPermissionsAsync();
    if (!p.granted) return "Notifications are off for WayTara. Turn them on in your phone's settings, under Apps, WayTara.";
    return (await register()) ? null : "Notifications could not be turned on right now. Try again in a moment.";
  } catch {
    return "Notifications could not be turned on right now. Try again in a moment.";
  }
}

/** Signed in and already allowed: the phone's address can change, so the server hears it again at every start. */
export async function pushAgain(): Promise<void> {
  if (await pushAllowed().catch(() => false)) await register().catch(() => false);
}

/** Calls back with the kind of each notification that comes while the app is open, or that is pressed. */
export function onNotice(cb: (kind: string) => void): () => void {
  const kind = (n: Notifications.Notification) => String((n.request.content.data as { kind?: unknown } | undefined)?.kind ?? "");
  const a = Notifications.addNotificationReceivedListener((n) => cb(kind(n)));
  const b = Notifications.addNotificationResponseReceivedListener((r) => cb(kind(r.notification)));
  return () => {
    a.remove();
    b.remove();
  };
}

/** Before signing out: this phone gets no more of this person's notifications. */
export async function pushOff(): Promise<void> {
  const token = kept<string>("push-token", "");
  if (token) await call("push", { token, forget: true }).catch(() => null);
  keep("push-token", "");
}
