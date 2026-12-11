import { NextResponse } from "next/server";
import { driverDb, driverToken, forgetDriver } from "@/lib/charge/driver";

export async function POST() {
  const token = await driverToken();
  if (token) await driverDb().rpc("charge_driver_sign_out", { p_token: token });
  await forgetDriver();
  return NextResponse.json({ ok: true });
}
