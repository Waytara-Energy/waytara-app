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

  // pay as you go (Subscriptions): the mandate's status, and the result of a collection
  const sub = (body.data ?? {}) as {
    subscription_details?: { subscription_id?: string; cf_subscription_id?: string | number; subscription_status?: string };
    subscription_id?: string;
    payment_id?: string;
    cf_payment_id?: string | number;
    payment_type?: string;
    payment_status?: string;
    failure_details?: { failure_reason?: string };
  };
  if (body.type === "SUBSCRIPTION_STATUS_CHANGED" && sub.subscription_details?.subscription_id) {
    const d = sub.subscription_details;
    await db.rpc("charge_mandate_update", {
      p_subscription_id: String(d.subscription_id),
      p_cf_subscription_id: d.cf_subscription_id != null ? String(d.cf_subscription_id) : null,
      p_session_id: null,
      p_cf_status: d.subscription_status ?? null,
      p_error: null,
    });
    return NextResponse.json({ ok: true });
  }
  if (body.type && ["SUBSCRIPTION_PAYMENT_SUCCESS", "SUBSCRIPTION_PAYMENT_FAILED", "SUBSCRIPTION_PAYMENT_CANCELLED"].includes(body.type) && sub.payment_id) {
    if (sub.payment_type === "CHARGE")
      await db.rpc("charge_mandate_collect_result", {
        p_payment_id: sub.payment_id,
        p_status: body.type.replace("SUBSCRIPTION_PAYMENT_", ""),
        p_cf_payment_id: sub.cf_payment_id != null ? String(sub.cf_payment_id) : null,
        p_error: sub.failure_details?.failure_reason ?? null,
      });
    return NextResponse.json({ ok: true });
  }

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
