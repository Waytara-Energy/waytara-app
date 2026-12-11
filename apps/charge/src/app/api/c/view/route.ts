import { NextRequest, NextResponse } from "next/server";
import { isUuid } from "@/lib/hub";
import { chargeView, driverToken, forgetDriver } from "@/lib/charge/driver";

// What the charger page shows the signed-in driver (polled while the page is open).
export async function GET(req: NextRequest) {
  const equipment = req.nextUrl.searchParams.get("equipment");
  if (!isUuid(equipment)) return NextResponse.json({ error: "Pick a charger." }, { status: 400 });
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const r = await chargeView(token, equipment);
  if (!r.ok) {
    if (r.signedOut) await forgetDriver();
    return NextResponse.json({ error: r.message, signedOut: r.signedOut }, { status: r.status });
  }
  return NextResponse.json(r.view, { headers: { "Cache-Control": "no-store" } });
}
