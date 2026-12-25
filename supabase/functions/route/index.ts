// The road route from the driver to one charger, from Ola Maps, for the line on the map (like Google Maps). Runs as a Supabase
// Edge Function on WayTara's own Supabase, at <supabase>/functions/v1/route, so the Ola key stays on the server.
//
//   POST { from: { lat, lng }, to: { lat, lng } }  ->  { line: [[lng, lat], ...], km, m, min }  or  { line: [] }
//
// Settings (only on the server): OLA_MAPS_KEY. Without it, or when Ola has no route, the answer is { line: [] } and the app
// draws a dotted straight line instead. The app asks only for the charger on the card, and again only after the driver moved.

const env = (k: string) => Deno.env.get(k) ?? "";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Point = { lat: number; lng: number };
const ok = (p: unknown): p is Point => {
  const x = p as Point;
  return !!x && Number.isFinite(x.lat) && Number.isFinite(x.lng) && Math.abs(x.lat) <= 90 && Math.abs(x.lng) <= 180;
};
const at = (p: Point) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

// Google's encoded polyline, 5 decimals: what Ola sends as overview_polyline
function decode(s: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < s.length) {
    for (const k of [0, 1]) {
      let shift = 0, n = 0, b: number;
      do {
        b = s.charCodeAt(i++) - 63;
        n |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20 && i < s.length);
      const d = n & 1 ? ~(n >> 1) : n >> 1;
      if (k === 0) lat += d;
      else lng += d;
    }
    out.push([Math.round(lng) / 1e5, Math.round(lat) / 1e5]);
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const body = (await req.json().catch(() => null)) as { from?: unknown; to?: unknown } | null;
  if (!ok(body?.from) || !ok(body?.to)) return json({ error: "Send from and to." }, 400);
  const key = env("OLA_MAPS_KEY");
  if (!key) return json({ line: [] });

  // the full directions, not /directions/basic: basic gave far too long a time (1 h 48 min for 18 km in Chennai, Google 38 min, full 41 min)
  const url = new URL("https://api.olamaps.io/routing/v1/directions");
  url.searchParams.set("origin", at(body.from));
  url.searchParams.set("destination", at(body.to));
  url.searchParams.set("api_key", key);
  try {
    const res = await fetch(url, { method: "POST", headers: { "X-Request-Id": crypto.randomUUID() }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return json({ line: [] });
    const data = (await res.json()) as { routes?: { overview_polyline?: string; legs?: { distance?: number; duration?: number }[] }[] };
    const r = data.routes?.[0];
    if (!r?.overview_polyline) return json({ line: [] });
    const line = decode(r.overview_polyline);
    const legs = r.legs ?? [];
    const m = legs.reduce((a, l) => a + (Number.isFinite(l.distance) ? (l.distance as number) : 0), 0);
    const sec = legs.reduce((a, l) => a + (Number.isFinite(l.duration) ? (l.duration as number) : 0), 0);
    return json({ line, km: Math.round(m / 100) / 10, m: Math.round(m), min: sec ? Math.max(1, Math.round(sec / 60)) : null });
  } catch {
    return json({ line: [] });
  }
});
