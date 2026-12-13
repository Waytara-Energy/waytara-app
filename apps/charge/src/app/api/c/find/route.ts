import { NextRequest, NextResponse } from "next/server";
import { findChargers } from "@/lib/charge/driver";
import { chargersNow } from "@/lib/hub";

// Public chargers for the map and the search page (signed out too): nearest first when lat/lng are given, matching q (site, charger or address).
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const num = (k: string, min: number, max: number) => {
    const v = Number(sp.get(k));
    return sp.get(k) !== null && Number.isFinite(v) && v >= min && v <= max ? v : null;
  };
  const lat = num("lat", -90, 90);
  const lng = num("lng", -180, 180);
  const q = (sp.get("q") ?? "").trim().slice(0, 60) || null;
  const list = await findChargers(lat !== null && lng !== null ? lat : null, lat !== null && lng !== null ? lng : null, q, 50);
  if (!list) return NextResponse.json({ error: "Chargers could not be found right now." }, { status: 502 });
  // the state of the nearest ones (available, in use, out of service) for the map and the cards
  const ask = list.slice(0, 30).filter((c) => !c.availability);
  if (ask.length) {
    const now = await chargersNow(ask.map((c) => c.id), null).catch(() => null);
    for (const c of ask) c.availability = now?.get(c.id)?.availability;
  }
  return NextResponse.json({ chargers: list }, { headers: { "Cache-Control": "no-store" } });
}
