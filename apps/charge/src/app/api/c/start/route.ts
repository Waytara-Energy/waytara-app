import { NextRequest, NextResponse } from "next/server";
import { hubGuestCommand, isUuid } from "@/lib/hub";
import { dbMessage, driverDb, driverToken } from "@/lib/charge/driver";
import { tokenScenario } from "@/lib/charge/sample";

// Start a charge: with the driver's registered allowance, their free allowance at this charger, a payment they made, their wallet (or the
// family owner's: from_owner; kwh = how much, capped at what the wallet covers), or the family owner's registered allowance. The database picks
// the pass behind it and gives a short session token; the hub checks it again, checks the car is plugged in, and starts with the kWh left as the
// target, so the charger stops there by itself. If the hub cannot be told, a wallet or family pass made for this charge is undone at once.
const SOURCES = ["access", "free", "paid", "wallet", "family"];

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { equipment?: unknown; source?: unknown; payment?: unknown; kwh?: unknown; from_owner?: unknown };
  if (!isUuid(b.equipment)) return NextResponse.json({ error: "Pick a charger." }, { status: 400 });
  if (typeof b.source !== "string" || !SOURCES.includes(b.source)) return NextResponse.json({ error: "Choose how to charge." }, { status: 400 });
  let kwh = typeof b.kwh === "number" && Number.isFinite(b.kwh) && b.kwh > 0 ? b.kwh : null;
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  // the driver's own limits (Limits page) cap a charge from their own wallet
  if (b.source === "wallet" && b.from_owner !== true) {
    const { data: left } = await driverDb().rpc("charge_my_limit_left", { p_token: token });
    if (typeof left === "number") {
      if (left < 0.5) return NextResponse.json({ error: "Your own limit is used up. Change it on the Limits page to charge more." }, { status: 409 });
      kwh = Math.min(kwh ?? left, left);
    }
  }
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
  const begun = data as unknown as { token: string; pass_id: string; kwh: number | null; price_per_kwh: number | null };
  // sample data: the charge is simulated, the charger is never told
  if (tokenScenario(token)) return NextResponse.json({ ok: true, queued: false, target_kwh: begun.kwh, price_per_kwh: begun.price_per_kwh });
  const r = await hubGuestCommand(b.equipment, "remote-start", begun.token);
  if (!r.ok) {
    if (b.source === "wallet" || b.source === "family") await driverDb().rpc("charge_begin_undo", { p_token: token, p_pass: begun.pass_id });
    return NextResponse.json({ error: r.message }, { status: r.status });
  }
  return NextResponse.json({ ok: true, queued: r.queued, target_kwh: r.targetKwh ?? begun.kwh, price_per_kwh: begun.price_per_kwh });
}
