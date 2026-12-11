import "server-only";
import { CashfreeError, createRefund, splitAfterPayment, vendorCredit } from "./cashfree";
import { driverDb } from "./driver";
import { settlePaidCharge } from "@waytara/charge/money";

// After a paid charge ends (or never starts within 10 minutes): the site's share goes to its vendor account (Easy Split after payment) and the
// rest goes back to the driver at once (a refund to the same UPI / card / bank). Each step is recorded as it happens, so a failed one is tried
// again the next minute (up to 20 times) and a done one is never repeated. Run by /api/cron/settle-charge-payments.
//
// Wallet charges are settled in the database (charge_wallet_settle: the kWh charged up to the kWh held, times the price, rounded down to the
// paisa); here the site's share is then credited to its vendor account, and money a driver took out of the wallet is refunded against their
// top-ups.

interface Due {
  id: string;
  order_id: string;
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
  const endReason = p.session_id ? (p.stop_reason ?? "ended") : "not_started";
  const refundNote = p.session_id ? "Unused part of the charge" : "Charge did not start";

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

interface PayoutDue {
  pass_id: string;
  vendor_id: string;
  amount: number;
  attempts: number;
}

interface WalletRefundDue {
  id: string;
  refund_id: string;
  order_id: string;
  amount: number;
  attempts: number;
}

/** A number unique to a wallet charge, for its vendor credit (the first 13 hex digits of its pass id: below 2^53). */
export const adjustmentIdOf = (passId: string) => parseInt(passId.replace(/-/g, "").slice(0, 13), 16);

export async function settleWallets(): Promise<{ charges: number; payouts: number; refunds: number; failed: number }> {
  const db = driverDb();
  const { data: settled, error } = await db.rpc("charge_wallet_settle");
  if (error) throw new Error(error.message);
  let payouts = 0;
  let refunds = 0;
  let failed = 0;

  const { data: pd } = await db.rpc("charge_payouts_due");
  for (const p of (pd ?? []) as unknown as PayoutDue[]) {
    let ok = false;
    let err: string | null = null;
    try {
      await vendorCredit(p.vendor_id, adjustmentIdOf(p.pass_id), Number(p.amount), "EV charging paid from WayTara wallets");
      ok = true;
    } catch (e) {
      // already credited (a retry after a lost answer)
      if (e instanceof CashfreeError && e.status === 409) ok = true;
      else err = errText(e);
    }
    await db.rpc("charge_payout_result", { p_pass: p.pass_id, p_ok: ok, p_error: err });
    if (ok) payouts++;
    else failed++;
  }

  const { data: rd } = await db.rpc("charge_wallet_refunds_due");
  for (const r of (rd ?? []) as unknown as WalletRefundDue[]) {
    try {
      const x = await createRefund({ orderId: r.order_id, refundId: r.refund_id, amount: Number(r.amount), note: "Money taken out of the wallet", speed: REFUND_SPEED });
      await db.rpc("charge_wallet_refund_result", { p_id: r.id, p_cf_refund_id: String(x.cf_refund_id), p_status: x.refund_status, p_arn: x.refund_arn ?? null, p_error: null });
      refunds++;
    } catch (e) {
      // a refund with this id already exists: the webhook brings its state
      const dup = e instanceof CashfreeError && e.status === 409;
      await db.rpc("charge_wallet_refund_result", { p_id: r.id, p_cf_refund_id: null, p_status: dup ? "PENDING" : "failed", p_arn: null, p_error: dup ? null : errText(e) });
      if (dup) refunds++;
      else failed++;
    }
  }
  return { charges: Number(settled ?? 0), payouts, refunds, failed };
}
