import { NextRequest, NextResponse } from "next/server";
import { roadRoute } from "@/lib/charge/route";

// The road from the driver to a charger, for the charger's map (Ola Maps directions; a straight line when it cannot be had).
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const n = (k: string) => Number(q.get(k));
  const from = { lat: n("from_lat"), lng: n("from_lng") };
  const to = { lat: n("to_lat"), lng: n("to_lng") };
  if (![from.lat, from.lng, to.lat, to.lng].every(Number.isFinite)) return NextResponse.json({ error: "No route." }, { status: 400 });
  return NextResponse.json(await roadRoute(from, to), { headers: { "Cache-Control": "private, max-age=300" } });
}
