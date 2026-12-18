import { NextRequest, NextResponse } from "next/server";
import type { Json } from "@waytara/supabase/types";
import { dbMessage, driverDb, driverToken } from "@/lib/charge/driver";
import { isUuid } from "@/lib/hub";

// The driver's cars: GET the list; POST { name, plate, battery_kwh } adds one ({ id, ... } changes it); POST { remove: id } takes one away.
const signedOut = () => NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
const failed = (error: { code?: string; message?: string } | null, text: string) => {
  const m = dbMessage(error, text);
  return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
};

async function list(token: string) {
  const { data, error } = await driverDb().rpc("charge_vehicles_mine", { p_token: token });
  return error ? failed(error, "Your cars could not be read right now.") : NextResponse.json({ cars: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const token = await driverToken();
  return token ? list(token) : signedOut();
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const token = await driverToken();
  if (!token) return signedOut();
  if (isUuid(b.remove)) {
    const { error } = await driverDb().rpc("charge_vehicle_remove", { p_token: token, p_id: b.remove });
    return error ? failed(error, "The car could not be removed. Try again.") : list(token);
  }
  if (typeof b.name !== "string" || !b.name.trim()) return NextResponse.json({ error: "Choose your car." }, { status: 400 });
  const battery = typeof b.battery_kwh === "number" && b.battery_kwh > 0 && b.battery_kwh <= 300 ? b.battery_kwh : null;
  const p: Record<string, Json> = { name: b.name.slice(0, 80), plate: typeof b.plate === "string" ? b.plate.slice(0, 20) : null, battery_kwh: battery };
  const { error } = await driverDb().rpc("charge_vehicle_save", { p_token: token, p_id: isUuid(b.id) ? b.id : null, p });
  return error ? failed(error, "The car could not be saved. Try again.") : list(token);
}
