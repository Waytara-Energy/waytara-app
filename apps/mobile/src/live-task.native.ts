import * as TaskManager from "expo-task-manager";
import { liveCard } from "../modules/live-charge";
import { carPicture } from "./data/car-picture";
import { liveText, type LiveInfo } from "./data/live-text";

// Silent pushes from the server keep the live charging card (lock screen, status bar) up to date while the app is in the background or
// closed. Defined when the app's code is first loaded (index.ts), because Android may start only this, without any screen.
export const LIVE_TASK = "waytara-live-charge";

interface LivePush extends LiveInfo {
  end?: boolean;
  /** "Tata Nexon EV": its picture is shown */
  car?: string | null;
}

/** The server's data, wherever Expo and Android put it. */
function livePush(payload: unknown): LivePush | null {
  const read = (x: unknown): Record<string, unknown> | null => {
    if (typeof x === "string") {
      try {
        return read(JSON.parse(x));
      } catch {
        return null;
      }
    }
    return x && typeof x === "object" ? (x as Record<string, unknown>) : null;
  };
  const p = read(payload);
  const d = read(p?.data) ?? p;
  for (const box of [d, read(d?.dataString), read(d?.body), read(d?.data)]) {
    const live = read(box?.live);
    if (live) return live as unknown as LivePush;
  }
  return null;
}

TaskManager.defineTask(LIVE_TASK, async ({ data }) => {
  const live = livePush(data);
  if (!live) return;
  if (live.end) liveCard.clear();
  else liveCard.show(liveText(live), carPicture(live.car)?.key ?? "");
});
