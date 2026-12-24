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
const RANK = { free: 0, busy: 1, off: 2 };

/** One mark on the map: a single place, or a bubble of places that would touch at this zoom. */
type Spot = { key: string; lat: number; lng: number; one?: Pin; pins: Pin[]; chargers: number; state: Pin["state"] };

/** How close (in screen points) two pins may come before they are one bubble. */
const NEAR = 54;

/**
 * The pins in groups for this zoom, worked out on the whole zoom level so they do not change while the map is moved. From zoom 14
 * every place stands on its own. The chosen pin is never in a group.
 */
function group(pins: Pin[], zoom: number, keep: string | null): Spot[] {
  const z = Math.floor(zoom);
  const single = (p: Pin): Spot => ({ key: p.id, lat: p.lat, lng: p.lng, one: p, pins: [p], chargers: p.count ?? 1, state: p.state });
  if (z >= 14) return pins.map(single);
  const size = 512 * 2 ** z;
  const xy = (p: Pin) => {
    const s = Math.sin((p.lat * Math.PI) / 180);
    return [((p.lng + 180) / 360) * size, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size] as const;
  };
  // the chosen one first, then the ones that work and the bigger places: they are what a bubble starts from
  const order = [...pins].sort((a, b) => (a.id === keep ? -1 : b.id === keep ? 1 : 0) || RANK[a.state] - RANK[b.state] || (b.count ?? 1) - (a.count ?? 1));
  const at = new Map(order.map((p) => [p.id, xy(p)]));
  const used = new Set<string>();
  const out: Spot[] = [];
  for (const p of order) {
    if (used.has(p.id)) continue;
    used.add(p.id);
    if (p.id === keep) {
      out.push(single(p));
      continue;
    }
    const [x, y] = at.get(p.id)!;
    const near = [p];
    for (const q of order) {
      if (used.has(q.id) || q.id === keep) continue;
      const [qx, qy] = at.get(q.id)!;
      if (Math.hypot(qx - x, qy - y) < NEAR) {
        used.add(q.id);
        near.push(q);
      }
    }
    if (near.length === 1) {
      out.push(single(p));
      continue;
    }
    const chargers = near.reduce((n, q) => n + (q.count ?? 1), 0);
    const best = near.reduce((b, q) => (RANK[q.state] < RANK[b] ? q.state : b), "off" as Pin["state"]);
    out.push({ key: `g:${near.map((q) => q.id).sort().join(",")}`, lat: near.reduce((n, q) => n + q.lat, 0) / near.length, lng: near.reduce((n, q) => n + q.lng, 0) / near.length, pins: near, chargers, state: best });
  }
  return out;
}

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
export default function ChargeMap({ pins, quiet, selected, me, toward, way, road, onSeen, compass, onFree, north, onTurn, reach, focus, padTop, padBottom, onPin }: { pins: Pin[]; quiet?: boolean; selected: string | null; me: Here | null; /** the way the phone faces, in degrees from north: a beam from the blue dot, like Google Maps */ toward?: number | null; /** the charger on the card: a dotted line from the blue dot to it */ way?: { lat: number; lng: number } | null; /** whether the blue dot is in sight (between the header and the card): the app shows the my-location button only when it is not */ onSeen?: (seen: boolean) => Promise<void>; /** the road there, from Ola Maps: drawn instead of the dotted line, with the time and km on it */ road?: { line: [number, number][]; km: number; m?: number | null; min: number | null } | null; /** compass mode, like Google Maps: the way the phone faces, in degrees from north; the map turns so that way is up and stays on the blue dot */ compass?: number | null; /** the map was moved by hand */ onFree?: () => Promise<void>; /** a new number turns the map back to north up */ north?: number; /** how far the map is turned, in degrees, when it changes */ onTurn?: (deg: number) => Promise<void>; /** the circle the chargers are looked for in */ reach?: { lat: number; lng: number; km: number } | null; focus: { lat: number; lng: number; zoom: number; key: number; both?: { lat: number; lng: number } } | null; padTop: number; padBottom: number; onPin: (id: string) => Promise<void>; dom?: import("expo/dom").DOMProps }) {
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

  // the pins, grouped like on a real map: pins that would touch at this zoom become one bubble with the number of chargers in it.
  // The groups are worked out per whole zoom level (like supercluster), so they stay put while the map is moved and only change
  // when it is zoomed. The chosen charger is never put in a group. A bubble pressed zooms in until its pins come apart.
  const pads = React.useRef({ top: padTop, bottom: padBottom });
  pads.current = { top: padTop, bottom: padBottom };
  const draw = React.useRef<() => void>(() => undefined);
  draw.current = () => {
    const m = map.current;
    if (!m) return;
    const want = new Map<string, Spot>();
    for (const g of group(pins, m.getZoom(), selected)) want.set(g.key, g);
    for (const [id, x] of marks.current)
      if (!want.has(id)) {
        x.m.remove();
        marks.current.delete(id);
      }
    for (const g of want.values()) {
      let x = marks.current.get(g.key);
      if (!x) {
        const el = document.createElement("button");
        el.type = "button";
        // absolute: the map places each pin with a transform; in the page's flow they would stand next to each other
        el.style.cssText = "position:absolute;top:0;left:0;padding:0;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent";
        el.innerHTML = g.one
          ? `<span class="pin-dot" style="display:flex;width:32px;height:32px;margin:6px;border-radius:99px;align-items:center;justify-content:center;border:2px solid rgba(255,255,255,.9);box-sizing:border-box;box-shadow:0 4px 14px rgba(0,0,0,.6);transition:transform .35s cubic-bezier(.2,.9,.3,1.2);animation:pin-in .28s cubic-bezier(.2,.9,.3,1.2)"><svg width="15" height="15" viewBox="0 0 24 24" fill="#fff"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg></span><span class="pin-n" style="position:absolute;top:0;right:0;min-width:18px;height:18px;padding:0 4px;box-sizing:border-box;border-radius:9px;background:#fff;color:#000;font:700 11px/18px system-ui,sans-serif;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.5);display:none"></span>`
          : `<span class="pin-dot" style="display:flex;margin:4px;border-radius:99px;align-items:center;justify-content:center;border:2px solid rgba(255,255,255,.92);box-sizing:border-box;box-shadow:0 0 0 6px rgba(22,168,98,.18),0 4px 14px rgba(0,0,0,.6);color:#fff;font:700 15px system-ui,sans-serif;animation:pin-in .28s cubic-bezier(.2,.9,.3,1.2)"></span>`;
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          const now = spots.current.get(g.key);
          if (!now) return;
          if (now.one) return void tap.current(now.one.id);
          // a bubble: zoom in on its pins until they come apart
          const mm = map.current;
          if (!mm) return;
          // through the same fit as the route: plain fitBounds adds the map's kept padding and then, the sum taller than the
          // screen, silently does nothing (the bubble seemed dead); and the map now stays there, as if moved by hand
          byHand.current = true;
          fitRef.current(
            now.pins.map((q) => [q.lng, q.lat] as [number, number]),
            Math.max(mm.getZoom() + 2, 13),
            650,
          );
        });
        x = { m: new ml.Marker({ element: el }).setLngLat([g.lng, g.lat]).addTo(m), el };
        marks.current.set(g.key, x);
      } else x.m.setLngLat([g.lng, g.lat]);
      const dot = x.el.querySelector(".pin-dot") as HTMLElement;
      const n = x.el.querySelector(".pin-n") as HTMLElement | null;
      if (g.one) {
        const p = g.one;
        if (n) {
          n.textContent = p.count && p.count > 1 ? String(p.count) : "";
          n.style.display = p.count && p.count > 1 ? "block" : "none";
        }
        x.el.setAttribute("aria-label", p.label);
        x.el.style.width = x.el.style.height = "44px";
        dot.style.background = TONE[p.state];
        dot.style.transform = p.id === selected ? "scale(1.35)" : "scale(1)";
        // the chosen one is on top, then the ones that work
        x.el.style.zIndex = p.id === selected ? "4" : p.state === "free" ? "2" : p.state === "busy" ? "1" : "0";
      } else {
        // a bubble grows a little with the number of chargers in it
        const at = Math.round(Math.min(56, 36 + Math.log2(g.chargers) * 4));
        x.el.style.width = x.el.style.height = `${at + 8}px`;
        dot.style.width = dot.style.height = `${at}px`;
        dot.style.background = TONE[g.state];
        dot.style.boxShadow = `0 0 0 6px ${TONE[g.state]}33,0 4px 14px rgba(0,0,0,.6)`;
        dot.textContent = String(g.chargers);
        x.el.setAttribute("aria-label", `${g.chargers} chargers at ${g.pins.length} places here. Zoom in`);
        x.el.style.zIndex = "3";
      }
      // a finger that starts on it moves the map
      x.el.style.pointerEvents = quiet ? "none" : "auto";
      (x.el as HTMLButtonElement).disabled = !!quiet;
    }
    spots.current = want;
  };
  const spots = React.useRef(new Map<string, Spot>());
  React.useEffect(() => draw.current(), [pins, quiet, selected]);
  // grouped again only when the zoom passes a whole level
  React.useEffect(() => {
    const m = map.current;
    if (!m) return;
    let level = Math.floor(m.getZoom());
    const zoom = () => {
      const z = Math.floor(m.getZoom());
      if (z === level) return;
      level = z;
      draw.current();
    };
    m.on("zoom", zoom);
    return () => void m.off("zoom", zoom);
  }, []);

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
      el.style.cssText = "width:20px;height:20px;pointer-events:none;z-index:60";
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

  // the beam shows the way the phone faces; when the map is turned (compass mode) the beam turns back by as much, so it still points that way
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

  // fit points between the header and the card, like Google Maps shows a route: maplibre adds the map's own padding (kept
  // from the last move) to the padding given here; together they were taller than the screen and the map then refused to
  // move. So give only what is missing, and shrink the margins if the room left would be too small.
  // the driver moved the map by hand (drag, pinch, turn): like Google Maps it then stays where they left it, until they pick
  // another place or press the location button; nothing else (new data, the card's height, a new road) pulls it back
  const byHand = React.useRef(false);
  const handSig = React.useRef("");
  const fitRef = React.useRef<(pts: [number, number][], maxZoom: number, duration: number) => void>(() => {});
  fitRef.current = (pts, maxZoom, duration) => {
    const m = map.current;
    if (!m || pts.length < 2) return;
    const h = m.getContainer().clientHeight;
    const kept = m.getPadding();
    let extraTop = 70;
    let extraBottom = 100;
    const room = h - (padTop + extraTop) - (padBottom + extraBottom);
    if (room < 140) {
      const cut = Math.min(extraTop + extraBottom, 140 - room);
      extraTop -= cut / 2;
      extraBottom -= cut / 2;
    }
    const pad = {
      top: Math.max(0, Math.round(padTop + extraTop - (kept.top ?? 0))),
      bottom: Math.max(0, Math.round(padBottom + extraBottom - (kept.bottom ?? 0))),
      left: Math.max(0, 64 - (kept.left ?? 0)),
      right: Math.max(0, 64 - (kept.right ?? 0)),
    };
    const lngs = pts.map((p) => p[0]);
    const lats = pts.map((p) => p[1]);
    m.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: pad, maxZoom, bearing: 0, pitch: 0, duration },
    );
  };

  // from the blue dot to the charger on the card, like Google Maps: the road there, thick and in WayTara green, with the drive time and km on
  // it; nothing until the road is known. When it comes, the map frames the whole road with the driver and the charger.
  const tag = React.useRef<ml.Marker | null>(null);
  // the road on the map, if any: while it is there the map keeps framing it (a new card height must not pull it back to the charger)
  const roadPts = React.useRef<[number, number][]>([]);
  React.useEffect(() => {
    const m = map.current;
    if (!m) return;
    const roadOn = !!(me && way && road && road.line.length > 1);
    const pts: [number, number][] = roadOn && road ? [[me!.lng, me!.lat], ...road.line, [way!.lng, way!.lat]] : [];
    const solid = { type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: pts } };
    const put = () => {
      const below = m.getLayer("me") ? "me" : undefined;
      const b = m.getSource("road") as ml.GeoJSONSource | undefined;
      if (b) b.setData(solid);
      else {
        m.addSource("road", { type: "geojson", data: solid });
        m.addLayer({ id: "road-edge", type: "line", source: "road", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#04331C", "line-width": 10 } }, below);
        m.addLayer({ id: "road", type: "line", source: "road", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color.greenTop, "line-width": 6 } }, below);
      }
    };
    if (m.isStyleLoaded() || m.getSource("road")) put();
    else m.once("load", put);
    roadPts.current = pts;
    if (roadOn && !turned.current && !byHand.current) fitRef.current(pts, 18, 700);
    // the time and km, in a small box on the middle of the road
    tag.current?.remove();
    tag.current = null;
    if (roadOn && road) {
      const mid = road.line[Math.floor(road.line.length / 2)];
      // under 1 km in metres, like Google Maps (rounded to 10 m)
      // the length of the road, measured along the line when the server did not send it
      const meters =
        road.m ??
        road.line.reduce((sum, p, i) => {
          if (!i) return sum;
          const q = road.line[i - 1];
          const rad = Math.PI / 180;
          const x = (p[0] - q[0]) * rad * Math.cos(((p[1] + q[1]) / 2) * rad);
          const y = (p[1] - q[1]) * rad;
          return sum + Math.hypot(x, y) * 6371000;
        }, 0);
      const far = meters < 1000 ? `${Math.max(10, Math.round(meters / 10) * 10)} m` : `${road.km} km`;
      const el = document.createElement("div");
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", `${road.min ? `${road.min} min drive, ` : ""}${far}`);
      el.style.cssText = `pointer-events:none;z-index:55;background:${color.green};color:#fff;border:1.5px solid rgba(255,255,255,.85);border-radius:14px;padding:8px 13px;font:700 15px/1.25 -apple-system,system-ui,sans-serif;box-shadow:0 3px 12px rgba(0,0,0,.5);display:flex;align-items:center;gap:8px;white-space:nowrap;animation:pin-in .25s ease-out`;
      el.innerHTML = `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg><span>${road.min ? `${road.min} min<br/>` : ""}<span style="font-weight:500;font-size:13px;opacity:.9">${far}</span></span>`;
      tag.current = new ml.Marker({ element: el, anchor: "bottom-left", offset: [6, -6] }).setLngLat(mid).addTo(m);
    }
    return () => void m.off("load", put);
  }, [me?.lat, me?.lng, way?.lat, way?.lng, road]);

  // is the blue dot in sight? told to the app only when that changes
  const seenCb = React.useRef(onSeen);
  React.useEffect(() => {
    seenCb.current = onSeen;
  }, [onSeen]);
  const seenWas = React.useRef<boolean | null>(null);
  React.useEffect(() => {
    const m = map.current;
    if (!m) return;
    const check = () => {
      let seen = false;
      if (me) {
        const p = m.project([me.lng, me.lat]);
        const c = m.getContainer();
        seen = p.x >= 16 && p.x <= c.clientWidth - 16 && p.y >= padTop && p.y <= c.clientHeight - padBottom;
      }
      if (byHand.current) seen = false;
      if (seen === seenWas.current) return;
      seenWas.current = seen;
      void seenCb.current?.(seen);
    };
    check();
    m.on("moveend", check);
    return () => void m.off("moveend", check);
  }, [me?.lat, me?.lng, padTop, padBottom]);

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
      if (!e.originalEvent) return;
      byHand.current = true;
      void free.current?.();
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
    m.on("zoomstart", drag);
    m.on("rotatestart", drag);
    m.on("pitchstart", drag);
    m.on("rotate", rot);
    return () => {
      m.off("dragstart", drag);
      m.off("zoomstart", drag);
      m.off("rotatestart", drag);
      m.off("pitchstart", drag);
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
    // moved by hand: stay, unless another place was picked or the location button pressed
    const sig = `${focus.key}|${selected ?? ""}`;
    if (byHand.current && sig === handSig.current) return;
    byHand.current = false;
    handSig.current = sig;
    if (roadPts.current.length > 1) return void fitRef.current(roadPts.current, 18, quick ? 0 : 500);
    // the charger and the driver near it: both on the screen, as close as they fit
    if (focus.both) {
      const b = focus.both;
      fitRef.current(
        [
          [b.lng, b.lat],
          [focus.lng, focus.lat],
        ],
        // a charger right next to the driver: zoom in until the two stand apart
        18,
        quick ? 0 : 900,
      );
      return;
    }
    // outside compass mode the map is always flat, north up
    // like Apple and Google maps: a short move glides, a long one flies (out, across, and in again on the place)
    const m = map.current;
    if (!m) return;
    const to = { center: [focus.lng, focus.lat] as [number, number], zoom: focus.zoom, bearing: 0, pitch: 0, padding: { top: padTop, bottom: padBottom, left: 0, right: 0 } };
    if (quick) return void m.jumpTo(to);
    const here = m.project([focus.lng, focus.lat]);
    const c = m.getContainer();
    const far = Math.hypot(here.x - c.clientWidth / 2, here.y - c.clientHeight / 2) > Math.max(c.clientWidth, c.clientHeight) * 0.6 || Math.abs(m.getZoom() - focus.zoom) > 2.5;
    // a fixed time: with maxDuration maplibre drops the animation (jumps) whenever the flight would be longer
    if (far) m.flyTo({ ...to, curve: 1.42, duration: Math.min(1700, 900 + Math.abs(m.getZoom() - focus.zoom) * 120 + Math.hypot(here.x - c.clientWidth / 2, here.y - c.clientHeight / 2) * 0.05), essential: true });
    else m.easeTo({ ...to, duration: 650 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, padTop, padBottom, still]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0a0f0c" }}>
      <style>{`html,body{margin:0;background:#0a0f0c;overscroll-behavior:none}.me-wave{position:absolute;inset:-2px;border-radius:99px;background:${color.me};opacity:0;animation:me 2.4s ease-out infinite}.me-halo{position:absolute;inset:-7px;border-radius:99px;background:${color.me};opacity:.18}@keyframes pin-in{0%{transform:scale(.4);opacity:0}100%{transform:scale(1);opacity:1}}@keyframes me{0%{transform:scale(.8);opacity:.5}100%{transform:scale(2.6);opacity:0}}@media (prefers-reduced-motion:reduce){.me-wave{animation:none}}`}</style>
      <div ref={box} style={{ width: "100%", height: "100%", opacity: ready ? 1 : 0, transition: "opacity .35s ease-out" }} />
      <div role="status" style={{ position: "absolute", top: padTop + 8, left: 0, right: 0, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
        {waiting ? <span style={{ padding: "8px 14px", borderRadius: 99, background: "rgba(16,24,20,.92)", border: "1px solid rgba(255,255,255,.12)", color: "#e8f0ec", font: "500 13px -apple-system, system-ui, sans-serif" }}>No internet for the map. Trying again…</span> : null}
      </div>
    </div>
  );
}
