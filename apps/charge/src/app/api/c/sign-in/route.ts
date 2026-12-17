import { NextRequest, NextResponse } from "next/server";
import { verifyFirebasePhoneToken } from "@/lib/charge/firebase-verify";
import { dbMessage, driverDb, keepDriver } from "@/lib/charge/driver";
import { sampleScenario, setSample } from "@/lib/charge/sample";

// The driver signs in with the phone number Firebase just verified by OTP (its ID token). WayTara keeps them signed in for 90 days on this phone.
// For local testing only (never in production): CHARGE_DEV_OTP=<6 digits> accepts that code for any number, without Firebase.
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { idToken?: unknown; phone?: unknown; devCode?: unknown };
  let phone: string | null = null;
  const devCode = process.env.NODE_ENV !== "production" ? process.env.CHARGE_DEV_OTP : undefined;
  if (typeof b.idToken === "string" && b.idToken.length < 5000) {
    const v = await verifyFirebasePhoneToken(b.idToken);
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: 401 });
    phone = v.phone;
  } else if (devCode && /^\d{6}$/.test(devCode) && typeof b.phone === "string" && b.devCode === devCode) {
    phone = b.phone;
  } else {
    return NextResponse.json({ error: "Verify your phone number first." }, { status: 400 });
  }
  // sample data with the test code (never in production): nobody is written down
  if (phone && typeof b.idToken !== "string" && (await sampleScenario()) === "visitor") {
    await setSample("new");
    return NextResponse.json({ ok: true, phone });
  }
  const { data, error } = await driverDb().rpc("charge_driver_sign_in", { p_phone: phone });
  if (error || !data) return NextResponse.json({ error: dbMessage(error, "Could not sign you in right now. Try again.").message }, { status: 400 });
  const r = data as unknown as { token: string; phone: string };
  await keepDriver(r.token);
  if ((await sampleScenario()) === "visitor") await setSample("new"); // sample data: after signing in, a new driver
  return NextResponse.json({ ok: true, phone: r.phone });
}
