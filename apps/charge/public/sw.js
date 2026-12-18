// WayTara Charge service worker (docs/CHARGE_APP_V5.md phase 10): the app opens fast and shows a page when offline (the app's own files are
// kept after the first visit; pages and API calls always go to the network first), and it shows the notifications the server pushes
// (a charge started, every 20 %, how it ended, the wallet running low), opening the right screen when one is tapped. Notices of one charge
// share a tag, so each replaces the one before; while it runs they have a "Stop charging" button that stops it without opening the app.
const CACHE = "wt-charge-v3";
const OFFLINE = "/offline.html";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/images/logo.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // the app's built files never change under the same name: cache first
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/_expo/static/") || url.pathname.startsWith("/assets/") || url.pathname.startsWith("/images/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              void caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }
  // pages: always the network (live data), the offline page when there is none
  if (req.mode === "navigate") e.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
});

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { title: "WayTara Charge", body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || "WayTara Charge", {
      body: d.body || "",
      icon: "/icon.png",
      badge: "/icon.png",
      tag: d.tag,
      // a new step of the same charge still buzzes; the end stays until it is seen
      renotify: Boolean(d.tag),
      requireInteraction: d.kind === "finished",
      actions: d.stop
        ? [
            { action: "stop", title: "Stop charging" },
            { action: "open", title: "Open" },
          ]
        : d.kind === "finished"
          ? [{ action: "open", title: "Receipt" }]
          : [],
      data: { url: d.url || "/", stop: d.stop || null, tag: d.tag },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  const url = data.url || "/";
  // "Stop charging": stop it here (the app's own sign-in goes along); say how it went, or open the app if it did not work
  if (e.action === "stop" && data.stop) {
    e.waitUntil(
      fetch("/api/c/stop", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ equipment: data.stop }) })
        .then((r) =>
          r.ok
            ? self.registration.showNotification("Stopping your charge…", { body: "You will get the receipt in a moment.", icon: "/icon.png", badge: "/icon.png", tag: data.tag })
            : self.clients.openWindow(url),
        )
        .catch(() => self.clients.openWindow(url)),
    );
    return;
  }
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          void c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
