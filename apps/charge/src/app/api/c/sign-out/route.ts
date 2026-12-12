import { NextResponse } from "next/server";
import { driverDb, driverToken, forgetDriver } from "@/lib/charge/driver";
import { sampleScenario, setSample } from "@/lib/charge/sample";

export async function POST() {
  if (await sampleScenario()) {
    await setSample("visitor"); // sample data: signing out shows the Visitor, the real sign-in stays
    return NextResponse.json({ ok: true });
  }
  const token = await driverToken();
  if (token) await driverDb().rpc("charge_driver_sign_out", { p_token: token });
  await forgetDriver();
  return NextResponse.json({ ok: true });
}
