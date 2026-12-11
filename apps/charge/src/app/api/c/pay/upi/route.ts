import { NextRequest, NextResponse } from "next/server";
import { CashfreeError, orderUpiLinks, orderUpiQr } from "@/lib/charge/cashfree";
import { driverToken } from "@/lib/charge/driver";

// Pay an order straight from a UPI app: given the payment session from /api/c/pay or /api/c/topup, Cashfree gives links that open Google Pay,
// PhonePe, Paytm, BHIM or any UPI app (or, with qr, a QR code for a computer). When Cashfree has not switched this on for the account
// ("S2S payments"), the answer says so and the app opens Cashfree's own checkout instead.
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { payment_session_id?: unknown; qr?: unknown };
  if (typeof b.payment_session_id !== "string" || b.payment_session_id.length < 10 || b.payment_session_id.length > 400)
    return NextResponse.json({ error: "No payment to open." }, { status: 400 });
  if (!(await driverToken())) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  try {
    if (b.qr === true) {
      const q = await orderUpiQr(b.payment_session_id);
      const qr = q.data?.payload?.qrcode ?? null;
      return qr ? NextResponse.json({ qr }) : NextResponse.json({ fallback: true });
    }
    const r = await orderUpiLinks(b.payment_session_id);
    const p = r.data?.payload ?? {};
    const pick = (...keys: string[]) => keys.map((k) => p[k]).find((v) => typeof v === "string" && v.length > 0) ?? null;
    const apps = { gpay: pick("gpay"), phonepe: pick("phonepe"), paytm: pick("paytm"), bhim: pick("bhim"), any: pick("default") };
    if (!apps.any && !apps.gpay && !apps.phonepe && !apps.paytm) return NextResponse.json({ fallback: true });
    return NextResponse.json({ apps });
  } catch (e) {
    console.warn("[charge/pay/upi]", e instanceof CashfreeError ? { status: e.status, body: e.body } : e);
    return NextResponse.json({ fallback: true });
  }
}
