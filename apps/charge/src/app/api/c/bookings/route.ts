import { NextRequest, NextResponse } from "next/server";
import { dbMessage, driverDb, driverToken } from "@/lib/charge/driver";
import { isUuid } from "@/lib/hub";

// The driver's bookings. GET: all of them; GET ?equipment=: what can be booked there (the open hours and the times that are gone).
// POST { equipment, car, start, minutes }: a new one; with { move: id } it takes the place of that one; POST { cancel: id }.
type Db = ReturnType<typeof driverDb>;
interface Mine {
  id: string;
  equipment_id: string;
  vehicle_id: string | null;
  start_at: string;
  end_at: string;
  state: string;
}

const signedOut = () => NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
const failed = (error: { code?: string; message?: string } | null, text: string) => {
  const m = dbMessage(error, text);
  return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
};
const create = (db: Db, token: string, b: { equipment: string; car: string; start: string; minutes: number }) =>
  db.rpc("charge_booking_create", { p_token: token, p_equipment: b.equipment, p_vehicle: b.car, p_start: b.start, p_minutes: b.minutes });

async function list(db: Db, token: string, id: string | null = null) {
  const { data, error } = await db.rpc("charge_bookings_mine", { p_token: token });
  return error ? failed(error, "Your bookings could not be read right now.") : NextResponse.json({ id, bookings: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest) {
  const token = await driverToken();
  if (!token) return signedOut();
  const equipment = req.nextUrl.searchParams.get("equipment");
  if (!equipment) return list(driverDb(), token);
  if (!isUuid(equipment)) return NextResponse.json({ error: "Pick a charger." }, { status: 400 });
  const { data, error } = await driverDb().rpc("charge_booking_times", { p_token: token, p_equipment: equipment });
  return error ? failed(error, "The free times could not be read right now.") : NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const token = await driverToken();
  if (!token) return signedOut();
  const db = driverDb();
  if (isUuid(b.cancel)) {
    const { error } = await db.rpc("charge_booking_cancel", { p_token: token, p_id: b.cancel });
    return error ? failed(error, "The booking could not be cancelled. Try again.") : list(db, token);
  }
  const start = typeof b.start === "string" ? Date.parse(b.start) : NaN;
  if (!isUuid(b.equipment) || !isUuid(b.car) || !Number.isFinite(start) || typeof b.minutes !== "number" || !Number.isInteger(b.minutes))
    return NextResponse.json({ error: "Choose a car and a time." }, { status: 400 });
  const want = { equipment: b.equipment, car: b.car, start: new Date(start).toISOString(), minutes: b.minutes };
  const first = await create(db, token, want);
  if (!first.error) {
    if (isUuid(b.move)) await db.rpc("charge_booking_cancel", { p_token: token, p_id: b.move });
    return list(db, token, first.data as unknown as string);
  }
  if (!isUuid(b.move)) return failed(first.error, "This time could not be booked. Try another one.");
  // The old booking itself can be in the way (the new time touches it, or the car has its three): it makes room, and comes back when that does not help.
  const { data: mine } = await db.rpc("charge_bookings_mine", { p_token: token });
  const old = ((mine ?? []) as unknown as Mine[]).find((x) => x.id === b.move && x.state === "booked");
  if (!old || !old.vehicle_id) return failed(first.error, "This time could not be booked. Try another one.");
  const gone = await db.rpc("charge_booking_cancel", { p_token: token, p_id: old.id });
  if (gone.error) return failed(gone.error, "The booking could not be moved. Try again.");
  const second = await create(db, token, want);
  if (!second.error) return list(db, token, second.data as unknown as string);
  const back = await create(db, token, { equipment: old.equipment_id, car: old.vehicle_id, start: old.start_at, minutes: Math.round((Date.parse(old.end_at) - Date.parse(old.start_at)) / 60_000) });
  if (back.error) {
    console.error("[charge/bookings] a moved booking could not be put back", back.error.code);
    return NextResponse.json({ error: "The new time is taken, and your old time could not be kept. Please book again.", lost: true }, { status: 409 });
  }
  return failed(second.error, "This time could not be booked. Your old time is kept.");
}
