import { NextRequest, NextResponse } from "next/server";
import { driverDb, driverToken } from "@/lib/charge/driver";
import { pushPublicKey } from "@/lib/charge/push";
import { readEndpoint, readPushBody } from "@/lib/push-body";

// Notifications on this phone (phase 10): GET the server's public key, POST turns this browser on for the signed-in driver, DELETE turns it off.
export async function GET() {
  return NextResponse.json({ key: pushPublicKey() });
}

export async function POST(req: NextRequest) {
  const sub = readPushBody(await req.json().catch(() => null));
  if (!sub) return NextResponse.json({ error: "This phone did not give a usable notification address." }, { status: 400 });
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { error } = await driverDb().rpc("charge_push_subscribe", { p_token: token, p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth, p_user_agent: req.headers.get("user-agent") });
  if (error) return NextResponse.json({ error: "Notifications could not be turned on right now." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const endpoint = readEndpoint(await req.json().catch(() => null));
  const token = await driverToken();
  if (endpoint && token) await driverDb().rpc("charge_push_unsubscribe", { p_token: token, p_endpoint: endpoint });
  return NextResponse.json({ ok: true });
}
