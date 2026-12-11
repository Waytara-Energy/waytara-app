import { NextRequest, NextResponse } from "next/server";
import { dbMessage, driverAccount, driverDb, driverToken, forgetDriver } from "@/lib/charge/driver";

// The driver's profile and account: GET name, wallet, family, registered allowances and totals; POST changes the name, what happens when a
// registered allowance runs out (stop, or charge on from the wallet) and pay as you go (on/off and its limit). Only the fields sent change.
export async function GET() {
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const a = await driverAccount(token);
  if (!a) {
    await forgetDriver();
    return NextResponse.json({ error: "Sign in again with your phone number.", signedOut: true }, { status: 401 });
  }
  return NextResponse.json(a, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as {
    name?: unknown;
    after_limit?: unknown;
    postpaid_on?: unknown;
    postpaid_limit?: unknown;
  };
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { error } = await driverDb().rpc("charge_driver_update", {
    p_token: token,
    p_name: typeof b.name === "string" ? b.name.slice(0, 60) : null,
    p_after_limit: b.after_limit === "stop" || b.after_limit === "wallet" ? b.after_limit : null,
    p_postpaid_on: typeof b.postpaid_on === "boolean" ? b.postpaid_on : null,
    p_postpaid_limit: typeof b.postpaid_limit === "number" && Number.isFinite(b.postpaid_limit) ? Math.round(b.postpaid_limit) : null,
  });
  if (error) {
    const m = dbMessage(error, "Could not save that. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  return NextResponse.json((await driverAccount(token)) ?? {});
}
