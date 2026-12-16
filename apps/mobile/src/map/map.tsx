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
// library (@maplibre/maplibre-react-native) with this same style.

export interface Pin {
  id: string;
  lat: number;
  lng: number;
  state: "free" | "busy" | "off";
  label: string;
}

const TONE = { free: "#16a862", busy: "#f59e0b", off: "#7c8782" };

export default function ChargeMap({ pins, selected, me, focus, padTop, padBottom, onPin }: { pins: Pin[]; selected: string | null; me: Here | null; focus: { lat: number; lng: number; zoom: number; key: number } | null; padTop: number; padBottom: number; onPin: (id: string) => Promise<void>; dom?: import("expo/dom").DOMProps }) {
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
    m.addControl(new ml.AttributionControl({ compact: true }), "top-left");
    m.touchZoomRotate.disableRotation();
    // the credits start closed ("i"), before and after the map has loaded
    const close = () => {
      const c = box.current?.querySelector(".maplibregl-ctrl-attrib");
      c?.classList.remove("maplibregl-compact-show");
      c?.removeAttribute("open");
    };
    close();
    m.once("styledata", close);
    m.once("load", close);
    // (they open by themselves when the map's data arrives late)
    m.on("sourcedata", (e) => void (e.sourceDataType === "metadata" && requestAnimationFrame(close)));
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
        el.style.cssText = "width:44px;height:44px;padding:0;border:0;background:none;cursor:pointer";
        el.innerHTML = `<span style="display:flex;width:32px;height:32px;margin:6px;border-radius:99px;align-items:center;justify-content:center;border:2px solid rgba(255,255,255,.9);box-sizing:border-box;box-shadow:0 4px 14px rgba(0,0,0,.6);transition:transform .35s cubic-bezier(.2,.9,.3,1.2)"><svg width="15" height="15" viewBox="0 0 24 24" fill="#fff"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg></span>`;
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          void tap.current(p.id);
        });
        x = { m: new ml.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(m), el };
        marks.current.set(p.id, x);
      }
      const dot = x.el.firstElementChild as HTMLElement;
      dot.style.background = TONE[p.state];
      dot.style.transform = p.id === selected ? "scale(1.35)" : "scale(1)";
    }
  }, [pins, selected]);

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
      el.innerHTML = `<span class="me-wave"></span><span style="position:absolute;inset:0;border-radius:99px;background:${color.me};border:3px solid #fff;box-sizing:border-box;box-shadow:0 2px 10px rgba(0,0,0,.6)"></span>`;
      dot.current = new ml.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(m);
    }
    const draw = () => {
      const data = { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: me ? [ring(me)] : [] } };
      const src = m.getSource("me") as ml.GeoJSONSource | undefined;
      if (src) return void src.setData(data);
      m.addSource("me", { type: "geojson", data });
      m.addLayer({ id: "me", type: "fill", source: "me", paint: { "fill-color": color.me, "fill-opacity": 0.14 } });
    };
    if (m.isStyleLoaded() || m.getSource("me")) draw();
    else m.once("load", draw);
    return () => void m.off("load", draw);
  }, [me]);

  const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  React.useEffect(() => {
    if (focus) map.current?.easeTo({ center: [focus.lng, focus.lat], zoom: focus.zoom, padding: { top: padTop, bottom: padBottom, left: 0, right: 0 }, duration: still ? 0 : 800 });
  }, [focus, padTop, padBottom, still]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0a0f0c" }}>
      <style>{`html,body{margin:0;background:#0a0f0c;overscroll-behavior:none}.maplibregl-ctrl-top-left{top:${padTop - 6}px;left:6px;opacity:.55}.me-wave{position:absolute;inset:-2px;border-radius:99px;background:${color.me};opacity:0;animation:me 2.4s ease-out infinite}@keyframes me{0%{transform:scale(.8);opacity:.5}100%{transform:scale(2.6);opacity:0}}@media (prefers-reduced-motion:reduce){.me-wave{animation:none}}`}</style>
      <div ref={box} style={{ width: "100%", height: "100%" }} />
      <div role="status" style={{ position: "absolute", top: padTop + 8, left: 0, right: 0, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
        {waiting ? <span style={{ padding: "8px 14px", borderRadius: 99, background: "rgba(16,24,20,.92)", border: "1px solid rgba(255,255,255,.12)", color: "#e8f0ec", font: "500 13px -apple-system, system-ui, sans-serif" }}>No internet for the map. Trying again…</span> : null}
      </div>
    </div>
  );
}
