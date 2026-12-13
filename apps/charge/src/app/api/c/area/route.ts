import { NextRequest, NextResponse } from "next/server";
import { placeById, searchPlaces } from "@/lib/geocode";

// The place a driver typed in the home search ("Adyar", "Phoenix Mall"), so the chargers can be listed nearest to it. Signed out too.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 3) return NextResponse.json({ place: null });
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  const near = sp.get("lat") !== null && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined;
  const found = await searchPlaces(q, near);
  let first = found?.[0] ?? null;
  if (first && (first.lat === null || first.lng === null) && first.placeId) first = await placeById(first.placeId);
  const place = first && first.lat !== null && first.lng !== null ? { name: first.line1?.split(",")[0]?.trim() || first.label, label: first.label, lat: first.lat, lng: first.lng } : null;
  return NextResponse.json({ place }, { headers: { "Cache-Control": "private, max-age=300" } });
}
