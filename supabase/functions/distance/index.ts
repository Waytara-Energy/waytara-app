// Road distance and driving time from the driver to the chargers on the screen, from Ola Maps. Runs as a Supabase Edge Function on
// WayTara's own Supabase, at <supabase>/functions/v1/distance, so the Ola key stays on the server and never ships inside the app.
//
//   POST { from: { lat, lng }, to: [{ id, lat, lng }, ...up to 10] }  ->  { roads: [{ id, km, min }] }
//
// Settings (only on the server): OLA_MAPS_KEY. Without it the answer is { roads: [] } and the app keeps the straight-line distance.
// The app asks only for the chargers on the screen, and only after the driver moved about 500 m, so few calls are made.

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
const at = (p: Point) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const body = (await req.json().catch(() => null)) as { from?: unknown; to?: unknown } | null;
  const to = Array.isArray(body?.to) ? (body.to as (Point & { id?: unknown })[]).filter((t) => ok(t) && typeof t.id === "string").slice(0, 10) : [];
  if (!ok(body?.from) || !to.length) return json({ error: "Send from and to." }, 400);
  const key = env("OLA_MAPS_KEY");
  if (!key) return json({ roads: [] });

  const url = new URL("https://api.olamaps.io/routing/v1/distanceMatrix/basic");
  url.searchParams.set("origins", at(body.from));
  url.searchParams.set("destinations", to.map(at).join("|"));
  url.searchParams.set("api_key", key);
  try {
    const res = await fetch(url, { headers: { "X-Request-Id": crypto.randomUUID() }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return json({ roads: [] });
    const data = (await res.json()) as { rows?: { elements?: { status?: string; distance?: number; duration?: number }[] }[] };
    const row = data.rows?.[0]?.elements ?? [];
    const roads = to.flatMap((t, i) => {
      const e = row[i];
      if (!e || (e.status && e.status !== "OK") || !Number.isFinite(e.distance)) return [];
      return [{ id: t.id as string, km: Math.round((e.distance as number) / 100) / 10, min: Number.isFinite(e.duration) ? Math.max(1, Math.round((e.duration as number) / 60)) : null }];
    });
    return json({ roads }, 200);
  } catch {
    return json({ roads: [] });
  }
});
