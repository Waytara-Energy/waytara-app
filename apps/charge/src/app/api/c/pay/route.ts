import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { isUuid } from "@/lib/hub";
import { publicOrigin } from "@/lib/public-origin";
import { CashfreeError, cashfreeConfig, createOrder } from "@/lib/charge/cashfree";
import { dbMessage, driverDb, driverToken } from "@/lib/charge/driver";

// The driver pays before charging: kWh (or an amount, turned into kWh at the price). The database checks they may pay here and records the order;
// Cashfree makes the order and its payment session, which the page opens (UPI, card, net banking). The charge starts once the payment is in.
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { equipment?: unknown; kwh?: unknown; amount?: unknown };
  if (!isUuid(b.equipment)) return NextResponse.json({ error: "Pick a charger." }, { status: 400 });
  const kwh = typeof b.kwh === "number" && Number.isFinite(b.kwh) ? b.kwh : null;
  const amount = typeof b.amount === "number" && Number.isFinite(b.amount) ? b.amount : null;
  if (kwh === null && amount === null) return NextResponse.json({ error: "Enter the kWh or the amount." }, { status: 400 });
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });

  const db = driverDb();
  const { data, error } = await db.rpc("charge_payment_create", { p_token: token, p_equipment: b.equipment, p_kwh: kwh, p_amount: amount });
  if (error || !data) {
    const m = dbMessage(error, "Could not start the payment. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  const p = data as unknown as { id: string; order_id: string; amount: number; kwh: number; phone: string; driver_id: string; test?: boolean };
  // test mode at this site: no payment page, the charge is ready to start (nothing is collected)
  if (p.test) return NextResponse.json({ test: true, order_id: p.order_id, amount: p.amount, kwh: p.kwh });
  const cfg = cashfreeConfig();
  if (!cfg) {
    await db.rpc("charge_payment_failed", { p_order_id: p.order_id, p_status: "failed" });
    return NextResponse.json({ error: "Paying to charge is not set up yet." }, { status: 503 });
  }
  const origin = publicOrigin(await headers());
  try {
    const order = await createOrder({
      orderId: p.order_id,
      amount: Number(p.amount),
      phone: p.phone,
      customerId: `drv_${p.driver_id.replace(/-/g, "").slice(0, 24)}`,
      returnUrl: `${origin}/c/${b.equipment}?order={order_id}`,
      notifyUrl: origin.startsWith("https://") ? `${origin}/api/webhooks/cashfree` : "",
      note: `EV charging ${p.kwh} kWh`,
    });
    await db.rpc("charge_payment_set_order", { p_id: p.id, p_cf_order_id: String(order.cf_order_id) });
    return NextResponse.json({ order_id: p.order_id, payment_session_id: order.payment_session_id, mode: cfg.env, amount: p.amount, kwh: p.kwh });
  } catch (e) {
    console.error("[charge/pay] create order", e instanceof CashfreeError ? { status: e.status, body: e.body } : e);
    await db.rpc("charge_payment_failed", { p_order_id: p.order_id, p_status: "failed" });
    return NextResponse.json({ error: "The payment page could not be opened. Try again." }, { status: 502 });
  }
}
