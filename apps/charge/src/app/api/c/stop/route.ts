import { NextRequest, NextResponse } from "next/server";
import { hubGuestCommand, isUuid } from "@/lib/hub";
import { dbMessage, driverDb, driverToken } from "@/lib/charge/driver";
import { tokenScenario } from "@/lib/charge/sample";

// Stop the driver's charge at a charger.
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { equipment?: unknown };
  if (!isUuid(b.equipment)) return NextResponse.json({ error: "Pick a charger." }, { status: 400 });
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { data, error } = await driverDb().rpc("charge_stop_token", { p_token: token, p_equipment: b.equipment });
  if (error || !data) {
    const m = dbMessage(error, "Could not stop right now. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  if (tokenScenario(token)) return NextResponse.json({ ok: true }); // sample data: simulated
  const r = await hubGuestCommand(b.equipment, "remote-stop", data as unknown as string);
  if (!r.ok) return NextResponse.json({ error: r.message }, { status: r.status });
  return NextResponse.json({ ok: true });
}
