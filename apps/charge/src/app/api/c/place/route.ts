import { NextRequest, NextResponse } from "next/server";
import { reversePlace } from "@/lib/geocode";

// The name of the place the driver is at, for the top of the home screen ("Anna Nagar, Chennai"). Signed out too; rounded to ~100 m.
export async function GET(req: NextRequest) {
  const lat = Number(req.nextUrl.searchParams.get("lat"));
  const lng = Number(req.nextUrl.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return NextResponse.json({ error: "No place." }, { status: 400 });
  const p = await reversePlace(Math.round(lat * 1000) / 1000, Math.round(lng * 1000) / 1000);
  const area = p?.line1?.split(",").slice(-2).join(",").trim() || null;
  return NextResponse.json({ name: area ?? p?.city ?? null, city: p?.city ?? null }, { headers: { "Cache-Control": "private, max-age=600" } });
}
