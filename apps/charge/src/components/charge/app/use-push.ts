"use client";

import * as React from "react";

// The service worker (offline page, notifications) and turning notifications on or off for this phone (phase 10).

export function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return Promise.resolve(null);
  return navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null);
}

const keyBytes = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

export type PushState = "unsupported" | "off" | "on" | "blocked" | "busy";

export function usePush(): { state: PushState; turnOn: () => Promise<string | null>; turnOff: () => Promise<void> } {
  const [state, setState] = React.useState<PushState>("busy");

  React.useEffect(() => {
    let off = false;
    void (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return !off && setState("unsupported");
      if (Notification.permission === "denied") return !off && setState("blocked");
      const reg = await registerServiceWorker();
      const sub = await reg?.pushManager.getSubscription();
      if (!off) setState(sub ? "on" : "off");
    })();
    return () => {
      off = true;
    };
  }, []);

  const turnOn = React.useCallback(async () => {
    setState("busy");
    const k = (await fetch("/api/c/push").then((r) => r.json()).catch(() => ({}))) as { key?: string | null };
    if (!k.key) {
      setState("off");
      return "Notifications are not set up on the server yet.";
    }
    if ((await Notification.requestPermission()) !== "granted") {
      setState(Notification.permission === "denied" ? "blocked" : "off");
      return "Allow notifications for WayTara Charge in your phone's settings.";
    }
    const reg = await registerServiceWorker();
    if (!reg) {
      setState("off");
      return "This browser cannot show notifications.";
    }
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(k.key) });
    const r = await fetch("/api/c/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
    if (!r.ok) {
      await sub.unsubscribe();
      setState("off");
      return "Notifications could not be turned on right now.";
    }
    setState("on");
    return null;
  }, []);

  const turnOff = React.useCallback(async () => {
    setState("busy");
    const reg = await registerServiceWorker();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/c/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setState("off");
  }, []);

  return { state, turnOn, turnOff };
}

/** Registers the service worker once the app has loaded (in the root layout). */
export function ServiceWorker() {
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    const t = setTimeout(() => void registerServiceWorker(), 2000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
