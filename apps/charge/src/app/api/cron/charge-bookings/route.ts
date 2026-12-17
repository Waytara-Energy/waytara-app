import { NextRequest, NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/cron-auth";
import { driverDb } from "@/lib/charge/driver";
import { hubGuestCommand } from "@/lib/hub";

// Drivers' charges that still run when somebody else's booked time begins are stopped, as if the driver had pressed stop. Called by the database's job
// 'charge-bookings' (every minute, only while there is one); a charger that does not answer is asked again a minute later.
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req, "charge-bookings")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await driverDb().rpc("charge_booking_stops_due");
  if (error) return NextResponse.json({ error: "The charges to stop could not be read." }, { status: 500 });
  const due = (data ?? []) as unknown as { equipment: string; token: string }[];
  const done = await Promise.all(due.map((d) => hubGuestCommand(d.equipment, "remote-stop", d.token)));
  for (const r of done) if (!r.ok) console.error("[charge] a charge could not be stopped for the next booking:", r.message);
  return NextResponse.json({ stopped: done.filter((r) => r.ok).length, failed: done.filter((r) => !r.ok).length });
}
