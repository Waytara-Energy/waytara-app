import { NextRequest, NextResponse } from "next/server";
import { findChargers } from "@/lib/charge/driver";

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
  return NextResponse.json({ chargers: list }, { headers: { "Cache-Control": "no-store" } });
}
