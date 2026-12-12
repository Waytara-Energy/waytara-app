import { NextRequest, NextResponse } from "next/server";
import { isUuid } from "@/lib/hub";
import { driverToken } from "@/lib/charge/driver";
import { siteBoard } from "@/lib/charge/board";

// A site's chargers with their live state, polled while the QR / charger list screen is open. Works signed out (names, power, price, state);
// signed in it also says what this driver may use at each charger.
export async function GET(req: NextRequest) {
  const site = req.nextUrl.searchParams.get("site");
  if (!isUuid(site)) return NextResponse.json({ error: "Pick a site." }, { status: 400 });
  const board = await siteBoard(site.toLowerCase(), await driverToken());
  if (!board) return NextResponse.json({ error: "This site was not found." }, { status: 404 });
  return NextResponse.json(board, { headers: { "Cache-Control": "no-store" } });
}
