import { NextResponse } from "next/server";
import { dbMessage, driverDb, driverToken, forgetDriver } from "@/lib/charge/driver";

// The driver's charges and payments at every site.
export async function GET() {
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { data, error } = await driverDb().rpc("charge_history", { p_token: token });
  if (error || !data) {
    const m = dbMessage(error, "Your charges could not be read right now.");
    if (m.signedOut) await forgetDriver();
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 502 });
  }
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
