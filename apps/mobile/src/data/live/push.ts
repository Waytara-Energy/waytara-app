import { call } from "./api";

// Notifications in a browser: the service worker of the site (apps/charge/public/sw.js) shows what the server sends.

const bytes = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

export const canPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Keeps the worker up to date, for the page that is shown without internet. */
export const worker = () => ("serviceWorker" in navigator ? navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null) : Promise.resolve(null));

/** Asks the browser and tells the server where to send them; why not, or null. */
export async function pushOn(): Promise<string | null> {
  if (!canPush()) return "This browser cannot show notifications. On an iPhone, add this page to your home screen first.";
  // asked first: a browser only shows its question right after a press
  if ((await Notification.requestPermission()) !== "granted") return "Notifications are blocked. Allow them for this page in your browser's settings.";
  const key = (await call<{ key?: string | null }>("push")).data.key;
  if (!key) return "Notifications are not set up yet.";
  try {
    const reg = await worker();
    const sub = await reg?.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    if (sub && (await call("push", sub.toJSON())).ok) return null;
    await sub?.unsubscribe();
  } catch {
    // said below
  }
  return "Notifications could not be turned on right now.";
}

export const pushAllowed = async () => canPush() && Notification.permission === "granted";
// the phone keeps its address fresh and forgets it at sign-out (push.native.ts); a browser's subscription stays with the browser
export const pushAgain = async () => {};
export const pushOff = async () => {};

/** In a browser the service worker shows them; the page is not told. */
export function onNotice(_cb: (kind: string) => void): () => void {
  return () => undefined;
}
