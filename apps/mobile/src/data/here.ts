import type { Charger } from "./chargers";

/** Where the phone is, and how exact that is (metres around it). Used while the app is open and never kept. */
export interface Here {
  lat: number;
  lng: number;
  acc: number;
}

const rad = (d: number) => (d * Math.PI) / 180;

/** Kilometres between two places, as the crow flies. */
export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** How far a charger is: from where the phone is, or the sample distance while that is not known. */
export const kmTo = (here: Here | null, c: Charger) => (here ? kmBetween(here, c) : c.km);

export const nearest = (here: Here, list: Charger[]) => list.reduce((best, c, i) => (kmBetween(here, c) < kmBetween(here, list[best]) ? i : best), 0);

/** Worse than this, the phone gives only a rough area ("Precise Location" is off, or no satellites yet). */
export const ROUGH = 500;

export const CLOSE_ZOOM = 15.4;
/** Close enough to see the streets, but with the whole circle of a rough position on the screen. */
export const zoomFor = (here: Here) => Math.max(5, Math.min(CLOSE_ZOOM, Math.log2((78271.5 * Math.cos(rad(here.lat)) * 140) / Math.max(1, here.acc))));

/** The circle around the position, as corners for the map. */
export function ring(here: Here, corners = 48): [number, number][] {
  const dLat = here.acc / 111_320;
  const dLng = dLat / Math.cos(rad(here.lat));
  return Array.from({ length: corners + 1 }, (_, i) => {
    const a = ((i % corners) / corners) * 2 * Math.PI;
    return [here.lng + dLng * Math.cos(a), here.lat + dLat * Math.sin(a)];
  });
}
