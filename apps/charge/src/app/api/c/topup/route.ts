import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { publicOrigin } from "@/lib/public-origin";
import { CashfreeError, cashfreeConfig, createOrder } from "@/lib/charge/cashfree";
import { dbMessage, driverDb, driverToken } from "@/lib/charge/driver";

// Add money to the wallet (or, with for_owner, to the wallet of the family one is in). WayTara collects it; it is spent by charges from the
// wallet and the rest can be taken back to the bank. While wallets are not live (charge_platform.wallet_live) the database credits test money
// at once and no payment page opens.
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { amount?: unknown; for_owner?: unknown; back?: unknown };
  const amount = typeof b.amount === "number" && Number.isFinite(b.amount) ? Math.round(b.amount * 100) / 100 : null;
  if (amount === null || amount < 10) return NextResponse.json({ error: "Add at least ₹10." }, { status: 400 });
  // where the payment page returns to: the wallet and limits page, the money page of the new site, or a charger page (pay by UPI to charge)
  const back = typeof b.back === "string" && /^\/(money|c\/[0-9a-f-]{36})$/.test(b.back) ? b.back : "/limits";
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });

  const db = driverDb();
  const { data, error } = await db.rpc("charge_topup_create", { p_token: token, p_amount: amount, p_for_owner: b.for_owner === true });
  if (error || !data) {
    const m = dbMessage(error, "Could not start the payment. Try again.");
    return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
  }
  const p = data as unknown as { id: string; order_id: string; amount: number; phone: string; driver_id: string; test?: boolean; wallet: unknown };
  if (p.test) return NextResponse.json({ test: true, order_id: p.order_id, amount: p.amount, wallet: p.wallet });
  const cfg = cashfreeConfig();
  if (!cfg) {
    await db.rpc("charge_payment_failed", { p_order_id: p.order_id, p_status: "failed" });
    return NextResponse.json({ error: "Paying is not set up yet." }, { status: 503 });
  }
  const origin = publicOrigin(await headers());
  try {
    const order = await createOrder({
      orderId: p.order_id,
      amount: Number(p.amount),
      phone: p.phone,
      customerId: `drv_${p.driver_id.replace(/-/g, "").slice(0, 24)}`,
      returnUrl: `${origin}${back}?order={order_id}`,
      notifyUrl: origin.startsWith("https://") ? `${origin}/api/webhooks/cashfree` : "",
      note: "WayTara wallet top-up",
    });
    await db.rpc("charge_payment_set_order", { p_id: p.id, p_cf_order_id: String(order.cf_order_id) });
    return NextResponse.json({ order_id: p.order_id, payment_session_id: order.payment_session_id, mode: cfg.env, amount: p.amount });
  } catch (e) {
    console.error("[charge/topup] create order", e instanceof CashfreeError ? { status: e.status, body: e.body } : e);
    await db.rpc("charge_payment_failed", { p_order_id: p.order_id, p_status: "failed" });
    return NextResponse.json({ error: "The payment page could not be opened. Try again." }, { status: 502 });
  }
}
