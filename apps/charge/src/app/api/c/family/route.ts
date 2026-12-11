import { NextRequest, NextResponse } from "next/server";
import { isUuid } from "@/lib/hub";
import { dbMessage, driverDb, driverFamily, driverToken } from "@/lib/charge/driver";

// Family and friends: GET the list; POST { phone, name, daily_kwh } adds or changes someone; POST { remove: id } removes them; POST { leave: true }
// leaves the family one is in.
export async function GET() {
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const f = await driverFamily(token);
  if (!f) return NextResponse.json({ error: "Sign in again with your phone number.", signedOut: true }, { status: 401 });
  return NextResponse.json(f, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { phone?: unknown; name?: unknown; daily_kwh?: unknown; remove?: unknown; leave?: unknown };
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const db = driverDb();
  let error: { message?: string; code?: string } | null;
  if (b.leave === true || isUuid(b.remove)) {
    ({ error } = await db.rpc("charge_family_remove", { p_token: token, p_id: b.leave === true ? null : (b.remove as string) }));
  } else {
    if (typeof b.phone !== "string" || b.phone.trim().length < 8) return NextResponse.json({ error: "Enter their phone number." }, { status: 400 });
    const daily = typeof b.daily_kwh === "number" && Number.isFinite(b.daily_kwh) && b.daily_kwh > 0 ? b.daily_kwh : null;
    const name = typeof b.name === "string" ? b.name.trim().slice(0, 40) : "";
    ({ error } = await db.rpc("charge_family_save", { p_token: token, p_phone: b.phone.trim(), p_name: name || null, p_daily_kwh: daily }));
  }
  if (error) {
    const m = dbMessage(error, "Could not save that. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  const f = await driverFamily(token);
  return NextResponse.json(f ?? {});
}
