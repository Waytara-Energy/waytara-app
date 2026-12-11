import { NextRequest, NextResponse } from "next/server";
import { hubGuestCommand, isUuid } from "@/lib/hub";
import { dbMessage, driverDb, driverToken } from "@/lib/charge/driver";

// Start a charge: with the driver's registered allowance, their free allowance at this charger, a payment they made, their kWh balance at the
// site (or the family owner's: from_owner), or the family owner's registered allowance. The database picks the
// pass behind it and gives a short session token; the hub checks it again, checks the car is plugged in, and starts with the kWh left as the target.
const SOURCES = ["access", "free", "paid", "balance", "family"];

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { equipment?: unknown; source?: unknown; payment?: unknown; kwh?: unknown; from_owner?: unknown };
  if (!isUuid(b.equipment)) return NextResponse.json({ error: "Pick a charger." }, { status: 400 });
  if (typeof b.source !== "string" || !SOURCES.includes(b.source)) return NextResponse.json({ error: "Choose how to charge." }, { status: 400 });
  const kwh = typeof b.kwh === "number" && Number.isFinite(b.kwh) && b.kwh > 0 ? b.kwh : null;
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { data, error } = await driverDb().rpc("charge_begin", {
    p_token: token,
    p_equipment: b.equipment,
    p_source: b.source,
    p_payment: isUuid(b.payment) ? b.payment : null,
    p_kwh: kwh,
    p_from_owner: b.from_owner === true,
  });
  if (error || !data) {
    const m = dbMessage(error, "Could not start right now. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  const r = await hubGuestCommand(b.equipment, "remote-start", (data as unknown as { token: string }).token);
  if (!r.ok) return NextResponse.json({ error: r.message }, { status: r.status });
  return NextResponse.json({ ok: true, queued: r.queued, target_kwh: r.targetKwh });
}
