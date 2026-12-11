import { NextRequest, NextResponse } from "next/server";
import { isUuid } from "@/lib/hub";
import { dbMessage, driverDb, driverToken } from "@/lib/charge/driver";

// Ask for the unused part of your balance at a site back. The settle job refunds it within a minute or two (once no charge from it is running).
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { site?: unknown };
  if (!isUuid(b.site)) return NextResponse.json({ error: "Pick a site." }, { status: 400 });
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { data, error } = await driverDb().rpc("charge_topup_refund", { p_token: token, p_site: b.site });
  if (error || !data) {
    const m = dbMessage(error, "Could not ask for the refund. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  return NextResponse.json(data);
}
