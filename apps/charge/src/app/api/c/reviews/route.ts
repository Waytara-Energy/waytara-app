import { NextRequest, NextResponse } from "next/server";
import { dbMessage, driverDb, driverToken, siteReviews } from "@/lib/charge/driver";
import { isUuid } from "@/lib/hub";

// GET ?site=: what drivers wrote about a site (signed out too); GET: the driver's own ratings. POST { session, stars, text }: rates the site of a charge.
export async function GET(req: NextRequest) {
  const site = req.nextUrl.searchParams.get("site");
  if (site) {
    if (!isUuid(site)) return NextResponse.json({ error: "Pick a site." }, { status: 400 });
    return NextResponse.json({ reviews: await siteReviews(site.toLowerCase()) }, { headers: { "Cache-Control": "private, max-age=60" } });
  }
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { data } = await driverDb().rpc("charge_reviews_mine", { p_token: token });
  return NextResponse.json({ reviews: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { session?: unknown; stars?: unknown; text?: unknown };
  if (!isUuid(b.session) || typeof b.stars !== "number" || !Number.isInteger(b.stars) || b.stars < 1 || b.stars > 5) return NextResponse.json({ error: "Choose 1 to 5 stars." }, { status: 400 });
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { error } = await driverDb().rpc("charge_review_save", { p_token: token, p_session: b.session, p_stars: b.stars, p_text: typeof b.text === "string" ? b.text.slice(0, 501) : "" });
  if (error) {
    const m = dbMessage(error, "Your rating could not be saved. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  return NextResponse.json({ ok: true });
}
