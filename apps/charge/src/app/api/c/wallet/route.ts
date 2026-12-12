import { NextRequest, NextResponse } from "next/server";
import { dbMessage, driverDb, driverToken, driverWallet, forgetDriver } from "@/lib/charge/driver";

// The wallet: GET its balance, what is held for charges and the ledger (top-ups, charges, money taken out); POST { withdraw: amount } takes
// money back to the bank (refunds against the driver's own top-ups, made by the settle job within a minute or two).
export async function GET() {
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const w = await driverWallet(token);
  if (!w) {
    await forgetDriver();
    return NextResponse.json({ error: "Sign in again with your phone number.", signedOut: true }, { status: 401 });
  }
  return NextResponse.json(w, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { withdraw?: unknown };
  const amount = typeof b.withdraw === "number" && Number.isFinite(b.withdraw) ? Math.round(b.withdraw * 100) / 100 : null;
  if (amount === null || amount < 1) return NextResponse.json({ error: "Enter how much to take out." }, { status: 400 });
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { data, error } = await driverDb().rpc("charge_wallet_withdraw", {
    p_token: token,
    p_amount: amount,
  });
  if (error || !data) {
    const m = dbMessage(error, "Could not take the money out. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  return NextResponse.json(data);
}
