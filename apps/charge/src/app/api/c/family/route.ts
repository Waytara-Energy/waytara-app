import { NextRequest, NextResponse } from "next/server";
import { isUuid } from "@/lib/hub";
import { dbMessage, driverDb, driverFamily, driverToken } from "@/lib/charge/driver";

// Family and friends: GET the list; POST { phone, name, daily_kwh, weekly_kwh, monthly_kwh, total_kwh, hours_from, hours_to, carry_forward }
// adds or changes someone (a missing limit = no limit); POST { extra: id, kwh } or { extra: id, rupees } adds extra kWh or ₹ for them; POST { remove: id } removes them;
// POST { leave: true } leaves the family one is in.
const kwhOr = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max ? Math.round(v * 1000) / 1000 : null);
const timeOr = (v: unknown) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);

export async function GET() {
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const f = await driverFamily(token);
  if (!f) return NextResponse.json({ error: "Sign in again with your phone number.", signedOut: true }, { status: 401 });
  return NextResponse.json(f, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const db = driverDb();
  let error: { message?: string; code?: string } | null;
  if (b.leave === true || isUuid(b.remove)) {
    ({ error } = await db.rpc("charge_family_remove", {
      p_token: token,
      p_id: b.leave === true ? null : (b.remove as string),
    }));
  } else if (isUuid(b.extra) && b.rupees !== undefined) {
    const rupees = typeof b.rupees === "number" && Number.isFinite(b.rupees) && b.rupees >= 10 && b.rupees <= 50000 ? Math.round(b.rupees * 100) / 100 : null;
    if (rupees === null) return NextResponse.json({ error: "Add between ₹10 and ₹50,000." }, { status: 400 });
    ({ error } = await db.rpc("charge_family_extra", {
      p_token: token,
      p_id: b.extra as string,
      p_rupees: rupees,
    }));
  } else if (isUuid(b.extra)) {
    const kwh = kwhOr(b.kwh, 500);
    if (kwh === null) return NextResponse.json({ error: "Add between 1 and 500 kWh." }, { status: 400 });
    ({ error } = await db.rpc("charge_family_extra", {
      p_token: token,
      p_id: b.extra as string,
      p_kwh: kwh,
    }));
  } else {
    if (typeof b.phone !== "string" || b.phone.trim().length < 8) return NextResponse.json({ error: "Enter their phone number." }, { status: 400 });
    const from = timeOr(b.hours_from);
    const to = timeOr(b.hours_to);
    if ((from === null) !== (to === null)) return NextResponse.json({ error: "Choose both a start and an end time, or no hours." }, { status: 400 });
    const name = typeof b.name === "string" ? b.name.trim().slice(0, 40) : "";
    ({ error } = await db.rpc("charge_family_save", {
      p_token: token,
      p_phone: b.phone.trim(),
      p_name: name || null,
      p_daily_kwh: kwhOr(b.daily_kwh, 200),
      p_weekly_kwh: kwhOr(b.weekly_kwh, 1000),
      p_monthly_kwh: kwhOr(b.monthly_kwh, 5000),
      p_total_kwh: kwhOr(b.total_kwh, 50000),
      p_hours_from: from,
      p_hours_to: to,
      p_carry_forward: b.carry_forward === true,
    }));
  }
  if (error) {
    const m = dbMessage(error, "Could not save that. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  const f = await driverFamily(token);
  return NextResponse.json(f ?? {});
}
