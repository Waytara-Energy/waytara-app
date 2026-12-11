import "server-only";
import { CashfreeError, createRefund, splitAfterPayment } from "./cashfree";
import { driverDb } from "./driver";
import { settlePaidCharge } from "@waytara/charge/money";

// After a paid charge ends (or never starts within 10 minutes): the site's share goes to its vendor account (Easy Split after payment) and the
// rest goes back to the driver at once (a refund to the same UPI / card / bank). Each step is recorded as it happens, so a failed one is tried
// again the next minute (up to 20 times) and a done one is never repeated. Run by /api/cron/settle-charge-payments.

interface Due {
  id: string;
  order_id: string;
  kind: "charge" | "topup";
  amount: number;
  price_per_kwh: number;
  kwh_bought: number;
  fee_pct: number;
  vendor_id: string;
  split_status: "none" | "done" | "failed" | "skipped";
  is_test: boolean;
  refund_id: string | null;
  settle_attempts: number;
  session_id: string | null;
  ended_at: string | null;
  stop_reason: string | null;
  kwh: number | null;
}

const REFUND_SPEED = process.env.CHARGE_REFUND_SPEED === "INSTANT" ? "INSTANT" : "STANDARD";
const errText = (e: unknown) => (e instanceof CashfreeError ? `${e.status}: ${e.message}` : e instanceof Error ? e.message : "failed").slice(0, 300);

export async function settleDuePayments(): Promise<{ due: number; done: number; failed: number }> {
  const db = driverDb();
  await db.rpc("charge_payments_expire");
  const { data, error } = await db.rpc("charge_payments_due");
  if (error) throw new Error(error.message);
  const due = (data ?? []) as unknown as Due[];
  let done = 0;
  let failed = 0;
  for (const p of due) {
    const r = await settleOne(p);
    if (r) done++;
    else failed++;
  }
  return { due: due.length, done, failed };
}

async function settleOne(p: Due): Promise<boolean> {
  const db = driverDb();
  const save = (x: Record<string, unknown>) =>
    db.rpc("charge_payment_settle", {
      p_id: p.id,
      p_session: p.session_id,
      p_kwh: null,
      p_used: null,
      p_site_amount: null,
      p_fee_amount: null,
      p_end_reason: null,
      p_split_status: null,
      p_split_error: null,
      p_refund_amount: null,
      p_refund_id: null,
      p_cf_refund_id: null,
      p_refund_status: null,
      p_refund_speed: null,
      p_refund_arn: null,
      p_refund_error: null,
      p_done: false,
      ...x,
    });

  // the charge ended but its kWh are not known (no meter values): left for staff, not refunded in full by mistake
  if (p.kwh === null) {
    await save({ p_split_error: "The charge's kWh are not known; settle it by hand." });
    return false;
  }

  const s = settlePaidCharge({ amount: Number(p.amount), pricePerKwh: Number(p.price_per_kwh), kwhDelivered: Number(p.kwh), feePct: Number(p.fee_pct) });
  // a top-up lot: stop_reason says why it closes (asked_back / used_up / expired); kwh is the part of it that was charged
  const topup = p.kind === "topup";
  const endReason = topup ? (p.stop_reason ?? "used_up") : p.session_id ? (p.stop_reason ?? "ended") : "not_started";
  const refundNote = topup ? "Unused balance" : p.session_id ? "Unused part of the charge" : "Charge did not start";

  // a test-mode charge: the figures are recorded, no money moves
  if (p.is_test) {
    await save({ p_kwh: s.kwh, p_used: s.used, p_site_amount: s.siteAmount, p_fee_amount: s.feeAmount, p_end_reason: endReason, p_split_status: "skipped", p_refund_amount: s.refund, p_refund_status: s.refund > 0 ? "TEST" : null, p_done: true });
    return true;
  }

  let splitStatus: Due["split_status"] = p.split_status;
  let splitError: string | null = null;
  if (splitStatus !== "done" && splitStatus !== "skipped") {
    if (s.siteAmount <= 0) splitStatus = "skipped";
    else {
      try {
        await splitAfterPayment(p.order_id, p.vendor_id, s.siteAmount);
        splitStatus = "done";
      } catch (e) {
        // already split (a retry after a lost answer)
        if (e instanceof CashfreeError && e.status === 409) splitStatus = "done";
        else {
          splitStatus = "failed";
          splitError = errText(e);
        }
      }
    }
  }

  let refund: { id: string; cf: string | null; status: string | null; speed: string | null; arn: string | null } | null = null;
  let refundError: string | null = null;
  if (s.refund > 0 && !p.refund_id) {
    const refundId = `R${p.order_id}`.slice(0, 40);
    try {
      const r = await createRefund({ orderId: p.order_id, refundId, amount: s.refund, note: refundNote, vendorId: p.vendor_id, speed: REFUND_SPEED });
      refund = { id: refundId, cf: String(r.cf_refund_id), status: r.refund_status, speed: r.refund_speed?.accepted ?? r.refund_speed?.requested ?? REFUND_SPEED, arn: r.refund_arn ?? null };
    } catch (e) {
      // a refund with this id already exists (a retry after a lost answer): keep its id, the webhook brings its state
      if (e instanceof CashfreeError && e.status === 409) refund = { id: refundId, cf: null, status: "PENDING", speed: REFUND_SPEED, arn: null };
      else refundError = errText(e);
    }
  }

  const refunded = s.refund === 0 || Boolean(p.refund_id) || refund !== null;
  const doneNow = (splitStatus === "done" || splitStatus === "skipped") && refunded;
  await save({
    p_kwh: s.kwh,
    p_used: s.used,
    p_site_amount: s.siteAmount,
    p_fee_amount: s.feeAmount,
    p_end_reason: endReason,
    p_split_status: splitStatus,
    p_split_error: splitError,
    p_refund_amount: s.refund,
    p_refund_id: refund?.id ?? null,
    p_cf_refund_id: refund?.cf ?? null,
    p_refund_status: refund?.status ?? null,
    p_refund_speed: refund?.speed ?? null,
    p_refund_arn: refund?.arn ?? null,
    p_refund_error: refundError,
    p_done: doneNow,
  });
  return doneNow;
}
