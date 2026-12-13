"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { mapStyle, type MapTheme } from "@/lib/map-style";
import "maplibre-gl/dist/maplibre-gl.css";

// The app's map (docs/CHARGE_APP_V5.md phases 2-3): WayTara's own light/dark style on OpenFreeMap tiles, a pin per charger (green free, amber
// busy, grey offline), the driver's blue dot, and optionally a route line. The library is loaded only when the map is shown.

export interface MapPin {
  id: string;
  lat: number;
  lng: number;
  tone: "free" | "busy" | "off";
  label: string;
}

const TONE = { free: "#10b981", busy: "#f59e0b", off: "#a1a1aa" };
const ROUTE_SOURCE = "wt-route";

export function MapView({
  pins,
  me,
  center,
  route,
  selected,
  onPin,
  padBottom = 0,
  padTop = 150,
  focus,
  className,
}: {
  pins: MapPin[];
  me: { lat: number; lng: number } | null;
  center?: { lat: number; lng: number } | null;
  route?: [number, number][] | null;
  selected?: string | null;
  onPin?: (id: string) => void;
  /** space at the bottom hidden by a sheet, so fitted pins stay in view */
  padBottom?: number;
  /** space at the top hidden by the header */
  padTop?: number;
  /** a point the map glides to (the charger card in the middle of the carousel, or the driver); a new key glides again to the same point */
  focus?: { lat: number; lng: number; key?: number } | null;
  className?: string;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  const map = React.useRef<import("maplibre-gl").Map | null>(null);
  const ml = React.useRef<typeof import("maplibre-gl") | null>(null);
  const markers = React.useRef<import("maplibre-gl").Marker[]>([]);
  const meMarker = React.useRef<import("maplibre-gl").Marker | null>(null);
  const fitted = React.useRef(false);
  const fittedMe = React.useRef<{ lat: number; lng: number } | null>(null);
  const focusOn = React.useRef(false);
  const [ready, setReady] = React.useState(false);
  const { resolvedTheme } = useTheme();
  const theme: MapTheme = resolvedTheme === "dark" ? "dark" : "light";
  const routeRef = React.useRef<{ line: [number, number][] | null; pad: number }>({ line: route ?? null, pad: padBottom });
  const onPinRef = React.useRef(onPin);
  React.useEffect(() => {
    onPinRef.current = onPin;
  }, [onPin]);

  // the map itself, once
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const lib = await import("maplibre-gl");
      if (cancelled || !box.current) return;
      // the worker is served from this site (copied by scripts/copy-map-worker.mjs)
      lib.setWorkerUrl(`/maplibre/maplibre-gl-worker.mjs?v=${lib.getVersion()}`);
      ml.current = lib;
      const start = center ?? me ?? (pins[0] ? { lat: pins[0].lat, lng: pins[0].lng } : { lat: 13.0827, lng: 80.2707 });
      map.current = new lib.Map({
        container: box.current,
        style: mapStyle(theme),
        center: [start.lng, start.lat],
        zoom: 12.5,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      });
      map.current.touchZoomRotate.disableRotation();
      map.current.on("load", () => {
        // the map's credits ("i") start closed on a phone, so they do not sit open behind the cards
        const attrib = box.current?.querySelector(".maplibregl-ctrl-attrib");
        attrib?.classList.remove("maplibregl-compact-show");
        attrib?.removeAttribute("open");
        setReady(true);
      });
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // the map is made once; later changes go through the effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the theme
  React.useEffect(() => {
    if (!ready || !map.current) return;
    map.current.setStyle(mapStyle(theme));
    map.current.once("styledata", () => drawRoute(map.current, ml.current, routeRef.current));
  }, [theme, ready]);

  // the pins
  React.useEffect(() => {
    const lib = ml.current;
    const m = map.current;
    if (!ready || !lib || !m) return;
    for (const x of markers.current) x.remove();
    markers.current = pins.map((p) => {
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", p.label);
      el.title = p.label;
      const big = p.id === selected;
      el.style.cssText = `width:${big ? 40 : 30}px;height:${big ? 40 : 30}px;border-radius:9999px;background:${TONE[p.tone]};border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;color:white;cursor:pointer`;
      el.innerHTML = `<svg width="${big ? 18 : 14}" height="${big ? 18 : 14}" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>`;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onPinRef.current?.(p.id);
      });
      return new lib.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(m);
    });
    // the first time there are pins: show them (and the driver) all; again when the driver's position moved more than 300 m
    const moved = !!me && fitted.current && !focusOn.current && (!fittedMe.current || metres(fittedMe.current, me) > 300);
    if ((!fitted.current || moved) && !center && (pins.length > 0 || me)) {
      fitted.current = true;
      fittedMe.current = me;
      const pts = [...pins.slice(0, 8).map((p) => [p.lng, p.lat] as [number, number]), ...(me ? [[me.lng, me.lat] as [number, number]] : [])];
      if (pts.length === 1) m.jumpTo({ center: pts[0], zoom: 14 });
      else if (pts.length > 1) {
        const b = new lib.LngLatBounds(pts[0], pts[0]);
        for (const p of pts) b.extend(p);
        m.fitBounds(b, { padding: { top: padTop, left: 40, right: 40, bottom: padBottom + 30 }, maxZoom: 15, duration: 0 });
      }
    }
  }, [pins, ready, selected, me, center, padBottom, padTop]);

  // the charger chosen in the carousel: the map glides to it, between the header and the cards
  const fLat = focus?.lat;
  const fLng = focus?.lng;
  const fKey = focus?.key;
  React.useEffect(() => {
    const m = map.current;
    focusOn.current = fLat !== undefined;
    if (!ready || !m || fLat === undefined || fLng === undefined) return;
    fitted.current = true;
    m.easeTo({ center: [fLng, fLat], zoom: Math.max(m.getZoom(), 14), padding: { top: padTop, bottom: padBottom + 20, left: 0, right: 0 }, duration: 700 });
  }, [fLat, fLng, fKey, ready, padTop, padBottom]);

  // the driver's dot
  React.useEffect(() => {
    const lib = ml.current;
    const m = map.current;
    if (!ready || !lib || !m) return;
    meMarker.current?.remove();
    if (!me) return;
    const el = document.createElement("div");
    el.style.cssText = "width:18px;height:18px;border-radius:9999px;background:#3b82f6;border:3px solid white;box-shadow:0 0 0 6px rgba(59,130,246,.25)";
    meMarker.current = new lib.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(m);
  }, [me, ready]);

  // a charger's map: centre on it
  React.useEffect(() => {
    if (ready && map.current && center && !route) map.current.jumpTo({ center: [center.lng, center.lat], zoom: 15 });
  }, [center, ready, route]);

  React.useEffect(() => {
    routeRef.current = { line: route ?? null, pad: padBottom };
    if (ready) drawRoute(map.current, ml.current, routeRef.current);
  }, [ready, route, padBottom]);

  // the library's own stylesheet makes its box position: relative, so the box sits inside a positioned wrapper
  return (
    <div className={className ?? "absolute inset-0"}>
      <div ref={box} className="h-full w-full" />
    </div>
  );
}

/** The route line on the map (redrawn after the style changes), and the map fitted to it. */
function drawRoute(m: import("maplibre-gl").Map | null, lib: typeof import("maplibre-gl") | null, r: { line: [number, number][] | null; pad: number }) {
  if (!m || !lib || !m.isStyleLoaded()) return;
  if (m.getLayer(ROUTE_SOURCE)) m.removeLayer(ROUTE_SOURCE);
  if (m.getSource(ROUTE_SOURCE)) m.removeSource(ROUTE_SOURCE);
  const line = r.line;
  if (!line || line.length < 2) return;
  m.addSource(ROUTE_SOURCE, { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } } });
  m.addLayer({ id: ROUTE_SOURCE, type: "line", source: ROUTE_SOURCE, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#10b981", "line-width": 5, "line-opacity": 0.9 } });
  const b = new lib.LngLatBounds(line[0], line[0]);
  for (const p of line) b.extend(p);
  m.fitBounds(b, { padding: { top: 90, left: 40, right: 40, bottom: r.pad + 40 }, maxZoom: 16, duration: 400 });
}

/** The driver's position, asked once (null until known or when refused). */
/** The driver's position; denied when it is off or refused. retry asks again (blocked: false, the browser's settings have to allow it). */
export function useMyPosition(): { me: { lat: number; lng: number } | null; denied: boolean; retry: () => Promise<boolean> } {
  const [me, setMe] = React.useState<{ lat: number; lng: number } | null>(null);
  const [denied, setDenied] = React.useState(false);
  const watch = React.useRef<number | null>(null);
  const best = React.useRef<{ lat: number; lng: number; acc: number } | null>(null);
  // The first answer can be a rough one (Wi-Fi or the network, often a few km off); the position is then watched with GPS for up to 30 s
  // and taken again whenever it is more precise and has moved more than 30 m. A cached position is never used.
  const ask = React.useCallback(
    () =>
      new Promise<boolean>((done) => {
        if (!("geolocation" in navigator)) {
          setDenied(true);
          return done(false);
        }
        if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
        let answered = false;
        const id = navigator.geolocation.watchPosition(
          (p) => {
            const next = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy || 9999 };
            const was = best.current;
            if (!was || next.acc < was.acc || metres(was, next) > Math.max(30, next.acc)) {
              best.current = next;
              if (!was || metres(was, next) > 30) setMe({ lat: next.lat, lng: next.lng });
            }
            setDenied(false);
            if (!answered) {
              answered = true;
              done(true);
            }
            if (next.acc <= 25) navigator.geolocation.clearWatch(id);
          },
          () => {
            if (!best.current) setDenied(true);
            if (!answered) {
              answered = true;
              done(!!best.current);
            }
          },
          { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
        );
        watch.current = id;
        setTimeout(() => navigator.geolocation.clearWatch(id), 30_000);
      }),
    [],
  );
  React.useEffect(() => {
    const t = setTimeout(() => void ask(), 0);
    return () => {
      clearTimeout(t);
      if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    };
  }, [ask]);
  return { me, denied, retry: ask };
}

/** Metres between two points (close enough for "has it moved"). */
function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const x = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  const y = b.lat - a.lat;
  return Math.sqrt(x * x + y * y) * 111_320;
}
