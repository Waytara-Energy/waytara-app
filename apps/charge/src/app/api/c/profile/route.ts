import { NextRequest, NextResponse } from "next/server";
import type { Json } from "@waytara/supabase/types";
import { dbMessage, driverDb, driverProfile, driverToken, forgetDriver } from "@/lib/charge/driver";

// The driver's profile: GET settings, their own limits with what is used, the pay-as-you-go mandate and the wallet; POST changes any of
// name, email, after_limit, postpaid_on, postpaid_limit, my_daily_kwh / my_weekly_kwh / my_monthly_kwh / my_total_kwh (null clears one),
// use_overall and reset_total. Only the fields sent change.
const KEYS: Record<string, "text" | "bool" | "num"> = {
  name: "text",
  email: "text",
  after_limit: "text",
  postpaid_on: "bool",
  postpaid_limit: "num",
  my_daily_kwh: "num",
  my_weekly_kwh: "num",
  my_monthly_kwh: "num",
  my_total_kwh: "num",
  use_overall: "bool",
  reset_total: "bool",
};

export async function GET() {
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const p = await driverProfile(token);
  if (!p) {
    await forgetDriver();
    return NextResponse.json({ error: "Sign in again with your phone number.", signedOut: true }, { status: 401 });
  }
  return NextResponse.json(p, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const patch: Record<string, Json> = {};
  for (const [k, t] of Object.entries(KEYS)) {
    if (!(k in b)) continue;
    const v = b[k];
    if (v === null && (t === "num" || k === "name" || k === "email")) patch[k] = null;
    else if (t === "text" && typeof v === "string") patch[k] = v.slice(0, 120);
    else if (t === "bool" && typeof v === "boolean") patch[k] = v;
    else if (t === "num" && typeof v === "number" && Number.isFinite(v)) patch[k] = v;
    else return NextResponse.json({ error: `Check ${k.replace(/_/g, " ")}.` }, { status: 400 });
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { data, error } = await driverDb().rpc("charge_driver_settings", { p_token: token, p: patch });
  if (error) {
    const m = dbMessage(error, "Could not save that. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  return NextResponse.json(data);
}
