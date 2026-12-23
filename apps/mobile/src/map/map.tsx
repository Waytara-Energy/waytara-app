"use dom";

import * as React from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import * as ml from "maplibre-gl";
import { ring, type Here } from "@/data/here";
import { color } from "@/ui/tokens";
import { keepTrying } from "./retry";
import { MAP_DATA, mapStyle } from "./style";
import { WORKER_CODE } from "./worker-code";

// The map behind every screen. It runs in a web view for now, so the design can be opened in Expo Go; the store version gets the native map
// library (@maplibre/maplibre-react-native) with this same style. Whose data it is has to be said: that is on the page Terms and privacy.

export interface Pin {
  id: string;
  lat: number;
  lng: number;
  state: "free" | "busy" | "off";
  label: string;
  /** chargers at this place: shown on the pin when more than one */
  count?: number;
}

const TONE = { free: "#16a862", busy: "#f59e0b", off: "#7c8782" };

/** A ring of `km` around a place, for the map. */
function circle(at: { lat: number; lng: number }, km: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * 2 * Math.PI;
    pts.push([at.lng + (km / (111.32 * Math.cos((at.lat * Math.PI) / 180))) * Math.sin(a), at.lat + (km / 110.57) * Math.cos(a)]);
  }
  return pts;
}

/** `quiet`: the chargers are only shown, pressing one does nothing; the map can still be moved and zoomed. */
export default function ChargeMap({ pins, quiet, selected, me, toward, compass, onFree, north, onTurn, reach, focus, padTop, padBottom, onPin }: { pins: Pin[]; quiet?: boolean; selected: string | null; me: Here | null; /** the way to the charger on the card, in degrees from north: a beam from the blue dot */ toward?: number | null; /** compass mode, like Google Maps: the way the phone faces, in degrees from north; the map turns so that way is up and stays on the blue dot */ compass?: number | null; /** the map was moved by hand */ onFree?: () => Promise<void>; /** a new number turns the map back to north up */ north?: number; /** how far the map is turned, in degrees, when it changes */ onTurn?: (deg: number) => Promise<void>; /** the circle the chargers are looked for in */ reach?: { lat: number; lng: number; km: number } | null; focus: { lat: number; lng: number; zoom: number; key: number; both?: { lat: number; lng: number } } | null; padTop: number; padBottom: number; onPin: (id: string) => Promise<void>; dom?: import("expo/dom").DOMProps }) {
  const box = React.useRef<HTMLDivElement>(null);
  const map = React.useRef<ml.Map | null>(null);
  const marks = React.useRef(new Map<string, { m: ml.Marker; el: HTMLElement }>());
  const tap = React.useRef(onPin);
  React.useEffect(() => {
    tap.current = onPin;
  }, [onPin]);

  const [waiting, setWaiting] = React.useState(false);
  React.useEffect(() => {
    if (!box.current) return;
    ml.setWorkerUrl(URL.createObjectURL(new Blob([WORKER_CODE], { type: "text/javascript" })));
    const m = new ml.Map({ container: box.current, style: mapStyle, center: [80.2649, 13.0435], zoom: 15.4, attributionControl: false, dragRotate: false, pitchWithRotate: false });
    m.touchZoomRotate.disableRotation();
    map.current = m;
    const stop = keepTrying(m, "t", MAP_DATA, setWaiting);
    const kept = marks.current;
    return () => {
      stop();
      kept.clear();
      m.remove();
      map.current = null;
    };
  }, []);

  React.useEffect(() => {
    const m = map.current;
    if (!m) return;
    for (const [id, x] of marks.current)
      if (!pins.some((p) => p.id === id)) {
        x.m.remove();
        marks.current.delete(id);
      }
    for (const p of pins) {
      let x = marks.current.get(p.id);
      if (!x) {
        const el = document.createElement("button");
        el.type = "button";
        el.setAttribute("aria-label", p.label);
        el.style.cssText = "position:relative;width:44px;height:44px;padding:0;border:0;background:none;cursor:pointer";
        el.innerHTML = `<span style="display:flex;width:32px;height:32px;margin:6px;border-radius:99px;align-items:center;justify-content:center;border:2px solid rgba(255,255,255,.9);box-sizing:border-box;box-shadow:0 4px 14px rgba(0,0,0,.6);transition:transform .35s cubic-bezier(.2,.9,.3,1.2)"><svg width="15" height="15" viewBox="0 0 24 24" fill="#fff"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg></span><span class="pin-n" style="position:absolute;top:0;right:0;min-width:18px;height:18px;padding:0 4px;box-sizing:border-box;border-radius:9px;background:#fff;color:#000;font:700 11px/18px system-ui,sans-serif;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.5);display:none"></span>`;
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          void tap.current(p.id);
        });
        x = { m: new ml.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(m), el };
        marks.current.set(p.id, x);
      }
      const dot = x.el.firstElementChild as HTMLElement;
      const n = x.el.querySelector(".pin-n") as HTMLElement | null;
      if (n) {
        n.textContent = p.count && p.count > 1 ? String(p.count) : "";
        n.style.display = p.count && p.count > 1 ? "block" : "none";
      }
      x.el.setAttribute("aria-label", p.label);
      dot.style.background = TONE[p.state];
      dot.style.transform = p.id === selected ? "scale(1.35)" : "scale(1)";
      // where two are close together, the chosen one is on top, then the ones that work
      x.el.style.zIndex = p.id === selected ? "3" : p.state === "free" ? "2" : p.state === "busy" ? "1" : "0";
      // a finger that starts on it moves the map
      x.el.style.pointerEvents = quiet ? "none" : "auto";
      (x.el as HTMLButtonElement).disabled = !!quiet;
    }
  }, [pins, quiet, selected]);

  // where the phone is: a blue dot, and a circle as large as the phone is unsure
  const dot = React.useRef<ml.Marker | null>(null);
  React.useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!me) {
      dot.current?.remove();
      dot.current = null;
    } else if (dot.current) dot.current.setLngLat([me.lng, me.lat]);
    else {
      const el = document.createElement("div");
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", "You are here");
      el.style.cssText = "width:20px;height:20px;pointer-events:none;z-index:2";
      el.innerHTML = `<svg class="me-way" width="140" height="140" viewBox="0 0 140 140" style="position:absolute;left:-60px;top:-60px;display:none;transform-origin:70px 70px;transition:transform .35s ease-out"><defs><radialGradient id="meway" cx="70" cy="70" r="70" gradientUnits="userSpaceOnUse"><stop offset=".1" stop-color="${color.me}" stop-opacity=".95"/><stop offset="1" stop-color="${color.me}" stop-opacity="0"/></radialGradient></defs><path d="M70 70 L37.1 8.2 A70 70 0 0 1 102.9 8.2 Z" fill="url(#meway)"/></svg><span class="me-halo"></span><span class="me-wave"></span><span style="position:absolute;inset:-1px;border-radius:99px;background:${color.me};border:3px solid #fff;box-sizing:border-box;box-shadow:0 1px 6px rgba(0,0,0,.55),0 0 0 1px rgba(0,0,0,.15)"></span>`;
      dot.current = new ml.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(m);
    }
    const draw = () => {
      const data = { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: me ? [ring(me)] : [] } };
      const src = m.getSource("me") as ml.GeoJSONSource | undefined;
      if (src) return void src.setData(data);
      m.addSource("me", { type: "geojson", data });
      m.addLayer({ id: "me", type: "fill", source: "me", paint: { "fill-color": color.me, "fill-opacity": 0.12 } });
      m.addLayer({ id: "me-edge", type: "line", source: "me", paint: { "line-color": color.me, "line-opacity": 0.35, "line-width": 1 } });
    };
    if (m.isStyleLoaded() || m.getSource("me")) draw();
    else m.once("load", draw);
    return () => void m.off("load", draw);
  }, [me]);

  // the beam turns to the charger; when the map is turned (compass mode) the beam turns back by as much, so it still points at the charger
  React.useEffect(() => {
    const m = map.current;
    const w = dot.current?.getElement().querySelector<SVGElement>(".me-way");
    if (!m || !w) return;
    const turn = () => {
      w.style.display = toward === null || toward === undefined ? "none" : "block";
      if (toward !== null && toward !== undefined) w.style.transform = `rotate(${toward - m.getBearing()}deg)`;
    };
    turn();
    m.on("rotate", turn);
    return () => void m.off("rotate", turn);
  }, [toward, me]);

  // compass mode: the map follows the blue dot and turns with the phone; a finger on the map ends it
  const free = React.useRef(onFree);
  React.useEffect(() => {
    free.current = onFree;
  }, [onFree]);
  const turned = React.useRef(false);
  React.useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (compass !== null && compass !== undefined && me) {
      turned.current = true;
      m.easeTo({ center: [me.lng, me.lat], bearing: compass, pitch: 45, padding: { top: padTop, bottom: padBottom, left: 0, right: 0 }, duration: 300 });
    } else if (turned.current) {
      turned.current = false;
      m.easeTo({ bearing: 0, pitch: 0, duration: 450 });
    }
  }, [compass, me, padTop, padBottom]);
  React.useEffect(() => {
    const m = map.current;
    if (!m) return;
    // a finger on the map: it no longer follows the blue dot (like Google Maps)
    const drag = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) void free.current?.();
    };
    // the turn of the map, for the compass button (only when it changes by a degree or more)
    let last = 0;
    const rot = () => {
      const b = Math.round(((m.getBearing() % 360) + 360) % 360);
      if (b !== last) {
        last = b;
        void turnTo.current?.(b);
      }
    };
    m.on("dragstart", drag);
    m.on("rotate", rot);
    return () => {
      m.off("dragstart", drag);
      m.off("rotate", rot);
    };
  }, []);
  const turnTo = React.useRef(onTurn);
  React.useEffect(() => {
    turnTo.current = onTurn;
  }, [onTurn]);
  // the compass button: north up again, with the same smooth turn
  React.useEffect(() => {
    if (!north) return;
    turned.current = false;
    map.current?.easeTo({ bearing: 0, pitch: 0, duration: 450 });
  }, [north]);

  // the circle the chargers are looked for in: it opens out from the blue dot, and grows to the next size while none is in it
  const shown = React.useRef(0);
  React.useEffect(() => {
    const m = map.current;
    if (!m) return;
    let frame = 0;
    const put = (km: number | null) => {
      const data = { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: reach && km ? [circle(reach, km)] : [] } };
      const src = m.getSource("reach") as ml.GeoJSONSource | undefined;
      if (src) return void src.setData(data);
      m.addSource("reach", { type: "geojson", data });
      m.addLayer({ id: "reach-fill", type: "fill", source: "reach", paint: { "fill-color": color.me, "fill-opacity": 0.07 } });
      m.addLayer({ id: "reach-line", type: "line", source: "reach", paint: { "line-color": color.me, "line-opacity": 0.75, "line-width": 1.5, "line-dasharray": [2, 2] } });
    };
    const run = () => {
      if (!reach) {
        shown.current = 0;
        return put(null);
      }
      const from = shown.current;
      const to = reach.km;
      const calm = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      const t0 = performance.now();
      const tick = (t: number) => {
        const k = calm ? 1 : Math.min(1, (t - t0) / 900);
        const km = from + (to - from) * (1 - Math.pow(1 - k, 3));
        shown.current = km;
        put(km);
        if (k < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    if (m.isStyleLoaded() || m.getSource("reach")) run();
    else m.once("load", run);
    return () => {
      cancelAnimationFrame(frame);
      m.off("load", run);
    };
  }, [reach?.lat, reach?.lng, reach?.km]);

  const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // the map stays hidden until its first place is known, and then opens right there: it never starts somewhere else and flies over
  const [ready, setReady] = React.useState(false);
  const first = React.useRef(true);
  React.useEffect(() => {
    const t = setTimeout(() => setReady(true), 4000);
    return () => clearTimeout(t);
  }, []);
  React.useEffect(() => {
    if (!focus) return;
    const quick = still || first.current;
    first.current = false;
    if (!ready) requestAnimationFrame(() => setReady(true));
    // in compass mode the map follows the blue dot by itself; another move here would stop the turn
    if (turned.current) return;
    // the charger and the driver near it: both on the screen, as close as they fit
    if (focus.both) {
      const b = focus.both;
      const m = map.current;
      if (!m) return;
      // the space left between the header and the card: if the padding would not leave room, the map refused to move at all
      const h = m.getContainer().clientHeight;
      const room = Math.max(0, h - 120);
      const want = padTop + padBottom + 64;
      const k = want > room ? room / want : 1;
      m.fitBounds(
        [
          [Math.min(b.lng, focus.lng), Math.min(b.lat, focus.lat)],
          [Math.max(b.lng, focus.lng), Math.max(b.lat, focus.lat)],
        ],
        { padding: { top: Math.round((padTop + 40) * k), bottom: Math.round((padBottom + 40) * k), left: 80, right: 80 }, maxZoom: focus.zoom, bearing: 0, pitch: 0, duration: quick ? 0 : 800 },
      );
      return;
    }
    // outside compass mode the map is always flat, north up
    map.current?.easeTo({ center: [focus.lng, focus.lat], zoom: focus.zoom, bearing: 0, pitch: 0, padding: { top: padTop, bottom: padBottom, left: 0, right: 0 }, duration: quick ? 0 : 800 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, padTop, padBottom, still]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0a0f0c" }}>
      <style>{`html,body{margin:0;background:#0a0f0c;overscroll-behavior:none}.me-wave{position:absolute;inset:-2px;border-radius:99px;background:${color.me};opacity:0;animation:me 2.4s ease-out infinite}.me-halo{position:absolute;inset:-7px;border-radius:99px;background:${color.me};opacity:.18}@keyframes me{0%{transform:scale(.8);opacity:.5}100%{transform:scale(2.6);opacity:0}}@media (prefers-reduced-motion:reduce){.me-wave{animation:none}}`}</style>
      <div ref={box} style={{ width: "100%", height: "100%", opacity: ready ? 1 : 0, transition: "opacity .35s ease-out" }} />
      <div role="status" style={{ position: "absolute", top: padTop + 8, left: 0, right: 0, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
        {waiting ? <span style={{ padding: "8px 14px", borderRadius: 99, background: "rgba(16,24,20,.92)", border: "1px solid rgba(255,255,255,.12)", color: "#e8f0ec", font: "500 13px -apple-system, system-ui, sans-serif" }}>No internet for the map. Trying again…</span> : null}
      </div>
    </div>
  );
}
