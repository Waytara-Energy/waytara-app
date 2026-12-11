// Directions from the driver to a charger: Ola Maps (OLA_MAPS_API_KEY, server only) gives the road route; without the key, or when it does
// not answer, the screen draws a straight line and offers Google Maps for turn-by-turn. The polyline decoding is pure and tested.

export interface Route {
  /** [lng, lat] pairs, ready for the map */
  line: [number, number][];
  meters: number | null;
  seconds: number | null;
  road: boolean;
}

/** Google's encoded polyline (precision 5) as [lng, lat] pairs. */
export function decodePolyline(s: string, precision = 5): [number, number][] {
  const f = 10 ** precision;
  const out: [number, number][] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let shift = 0;
    let res = 0;
    let b: number;
    do {
      b = s.charCodeAt(i++) - 63;
      res |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && i <= s.length);
    return res & 1 ? ~(res >> 1) : res >> 1;
  };
  while (i < s.length) {
    lat += next();
    lng += next();
    out.push([lng / f, lat / f]);
  }
  return out;
}

/** Distance in metres along the earth between two points. */
export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

export const straightRoute = (from: { lat: number; lng: number }, to: { lat: number; lng: number }): Route => ({
  line: [
    [from.lng, from.lat],
    [to.lng, to.lat],
  ],
  meters: Math.round(haversine(from, to) * 1.3),
  seconds: null,
  road: false,
});

export async function roadRoute(from: { lat: number; lng: number }, to: { lat: number; lng: number }): Promise<Route> {
  const key = process.env.OLA_MAPS_API_KEY?.trim();
  if (!key) return straightRoute(from, to);
  try {
    const url = `https://api.olamaps.io/routing/v1/directions?origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&mode=driving&alternatives=false&steps=false&overview=full&api_key=${encodeURIComponent(key)}`;
    const res = await fetch(url, { method: "POST", signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return straightRoute(from, to);
    const j = (await res.json()) as { routes?: { overview_polyline?: string; legs?: { distance?: number; duration?: number }[] }[] };
    const r = j.routes?.[0];
    if (!r?.overview_polyline) return straightRoute(from, to);
    const legs = r.legs ?? [];
    return {
      line: decodePolyline(r.overview_polyline),
      meters: legs.reduce((s, l) => s + (l.distance ?? 0), 0) || null,
      seconds: legs.reduce((s, l) => s + (l.duration ?? 0), 0) || null,
      road: true,
    };
  } catch {
    return straightRoute(from, to);
  }
}

/** "1.2 km" / "800 m"; "12 min" / "1 h 5 min". */
export const distanceText = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10_000 ? 0 : 1)} km` : `${Math.max(50, Math.round(m / 50) * 50)} m`);
export const durationText = (s: number) => {
  const min = Math.max(1, Math.round(s / 60));
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
};

/** Google Maps directions to a point (opens the Maps app on a phone). */
export const googleMapsUrl = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
