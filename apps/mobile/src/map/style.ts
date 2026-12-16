// The app's map: the WayTara dark map (apps/charge/src/lib/map-style.ts) made darker and greener for the glass on top of it. Streets, their
// names, parks, water and buildings; nothing else.
import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

const C = { land: "#0a0f0c", green: "#0f2418", water: "#08191c", building: "#17211c", edge: "#26352d", small: "#1b2721", mid: "#24342c", big: "#2c4a3a", label: "#8ea398", halo: "#060a08" };
const CREDIT = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

const width = (...stops: [number, number][]) => ["interpolate", ["exponential", 1.5], ["zoom"], ...stops.flat()] as never;
const isClass = (...c: string[]) => ["in", ["get", "class"], ["literal", c]] as never;
const src = (id: string, layer: string) => ({ id, source: "t", "source-layer": layer });
const road = (id: string, minzoom: number, c: string, w: never, classes: string[]): LayerSpecification => ({
  ...src(id, "transportation"),
  type: "line",
  minzoom,
  filter: isClass(...classes),
  layout: { "line-cap": "round", "line-join": "round" },
  paint: { "line-color": c, "line-width": w },
});

export const MAP_DATA = "https://tiles.openfreemap.org/planet";

export const mapStyle: StyleSpecification = {
  version: 8,
  name: "WayTara Charge",
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: { t: { type: "vector", url: MAP_DATA, attribution: CREDIT } },
  layers: [
    { id: "land", type: "background", paint: { "background-color": C.land } },
    { ...src("cover", "landcover"), type: "fill", filter: isClass("wood", "grass", "wetland"), paint: { "fill-color": C.green } },
    { ...src("use", "landuse"), type: "fill", filter: isClass("cemetery", "pitch", "playground", "stadium", "track", "school", "college", "university"), paint: { "fill-color": C.green, "fill-opacity": 0.7 } },
    { ...src("park", "park"), type: "fill", paint: { "fill-color": C.green } },
    { ...src("water", "water"), type: "fill", paint: { "fill-color": C.water } },
    { ...src("waterway", "waterway"), type: "line", paint: { "line-color": C.water, "line-width": width([8, 0.5], [14, 2], [18, 6]) } },
    { ...src("building", "building"), type: "fill", minzoom: 13, paint: { "fill-color": C.building, "fill-outline-color": C.edge } },
    road("small", 13, C.small, width([13, 0.6], [16, 4], [20, 16]), ["minor", "service"]),
    road("mid", 10, C.mid, width([10, 0.5], [13, 1.6], [16, 6], [20, 20]), ["secondary", "tertiary"]),
    road("big", 5, C.big, width([5, 0.5], [12, 2], [16, 8], [20, 26]), ["primary", "trunk", "motorway"]),
    {
      ...src("names", "transportation_name"),
      type: "symbol",
      minzoom: 13,
      layout: {
        "symbol-placement": "line",
        "symbol-spacing": 320,
        "text-field": ["coalesce", ["get", "name:latin"], ["get", "name:en"], ["get", "name"]] as never,
        "text-font": ["Noto Sans Regular"],
        "text-size": 12,
        "text-max-angle": 30,
      },
      paint: { "text-color": C.label, "text-halo-color": C.halo, "text-halo-width": 1.5 },
    },
  ],
};
