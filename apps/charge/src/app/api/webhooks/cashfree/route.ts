import { NextRequest, NextResponse } from "next/server";
import { methodOf, webhookSignatureOk, type CfPayment } from "@/lib/charge/cashfree";
import { driverDb } from "@/lib/charge/driver";
import type { Json } from "@waytara/supabase/types";

// Cashfree's webhooks for paid charging: a payment succeeded (the driver may start), a refund finished (with the bank's reference). Every call is
// kept as it came in (charge_payment_events), signed or not; only signed ones change anything. Answered 200 quickly, as Cashfree retries otherwise.
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const ok = webhookSignatureOk(raw, req.headers.get("x-webhook-timestamp"), req.headers.get("x-webhook-signature"));
  let body: { type?: string; data?: { order?: { order_id?: string }; payment?: CfPayment & { payment_status?: string }; refund?: Record<string, unknown> } } = {};
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad body" }, { status: 400 });
  }
  const db = driverDb();
  const orderId = body.data?.order?.order_id ?? (typeof body.data?.refund?.order_id === "string" ? (body.data.refund.order_id as string) : null);
  await db.rpc("charge_payment_event", { p_order_id: orderId, p_type: body.type ?? null, p_ok: ok, p_body: JSON.parse(raw) as Json });
  if (!ok) return NextResponse.json({ error: "bad signature" }, { status: 401 });

  if (body.type === "PAYMENT_SUCCESS_WEBHOOK" && orderId && body.data?.payment) {
    const pay = body.data.payment;
    const m = methodOf(pay.payment_method);
    const { error } = await db.rpc("charge_payment_paid", {
      p_order_id: orderId,
      p_amount: Number(pay.payment_amount),
      p_cf_payment_id: String(pay.cf_payment_id),
      p_method: m.method,
      p_detail: m.detail,
      p_bank_reference: pay.bank_reference ?? null,
      p_paid_at: pay.payment_time ?? null,
    });
    // an order of another product of the same account: nothing to do
    if (error && error.code !== "P0002") return NextResponse.json({ error: error.message }, { status: 500 });
  } else if (body.type === "REFUND_STATUS_WEBHOOK" && body.data?.refund) {
    const r = body.data.refund;
    await db.rpc("charge_refund_update", {
      p_refund_id: String(r.refund_id ?? ""),
      p_status: String(r.refund_status ?? ""),
      p_arn: typeof r.refund_arn === "string" ? r.refund_arn : null,
      p_processed_at: typeof r.processed_at === "string" ? r.processed_at : null,
    });
  }
  return NextResponse.json({ ok: true });
}
