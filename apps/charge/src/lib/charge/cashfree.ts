import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Json } from "@waytara/supabase/types";

// Cashfree Payment Gateway for paid charging (docs: cashfree.com/docs, API 2025-01-01): orders, the payments of an order, refunds, Easy Split
// "split after payment" to the site's vendor account, and the webhook signature. WayTara's own merchant account collects every payment.
//
// Settings: CASHFREE_PG_CLIENT_ID, CASHFREE_PG_CLIENT_SECRET, CASHFREE_PG_ENV ("sandbox" | "production"); the partner checks' CASHFREE_CLIENT_ID,
// CASHFREE_CLIENT_SECRET and CASHFREE_ENV are used when the PG ones are not set.

const API_VERSION = "2025-01-01";

export function cashfreeConfig(): { id: string; secret: string; env: "sandbox" | "production"; base: string } | null {
  const id = process.env.CASHFREE_PG_CLIENT_ID || process.env.CASHFREE_CLIENT_ID;
  const secret = process.env.CASHFREE_PG_CLIENT_SECRET || process.env.CASHFREE_CLIENT_SECRET;
  if (!id || !secret) return null;
  const env = (process.env.CASHFREE_PG_ENV || process.env.CASHFREE_ENV) === "production" ? "production" : "sandbox";
  return { id, secret, env, base: env === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg" };
}

export class CashfreeError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
  }
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
  const cfg = cashfreeConfig();
  if (!cfg) throw new CashfreeError("Payments are not set up.", 503, null);
  const res = await fetch(`${cfg.base}${path}`, {
    method,
    headers: {
      "x-client-id": cfg.id,
      "x-client-secret": cfg.secret,
      "x-api-version": API_VERSION,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(idempotencyKey ? { "x-idempotency-key": idempotencyKey } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  if (!res.ok) {
    const msg = (json as { message?: string } | null)?.message ?? `Cashfree ${res.status}`;
    throw new CashfreeError(msg, res.status, json);
  }
  return json as T;
}

export interface CfOrder {
  cf_order_id: string | number;
  order_id: string;
  order_status: string;
  order_amount: number;
  payment_session_id: string;
}

export function createOrder(o: { orderId: string; amount: number; phone: string; customerId: string; returnUrl: string; notifyUrl: string; note: string }): Promise<CfOrder> {
  return call<CfOrder>(
    "POST",
    "/orders",
    {
      order_id: o.orderId,
      order_amount: o.amount,
      order_currency: "INR",
      customer_details: { customer_id: o.customerId, customer_phone: o.phone.replace(/^\+91/, "") },
      order_meta: { return_url: o.returnUrl, notify_url: o.notifyUrl },
      order_note: o.note.slice(0, 200),
      order_expiry_time: new Date(Date.now() + 20 * 60_000).toISOString(),
    },
    o.orderId,
  );
}

export interface CfPayment {
  cf_payment_id: string | number;
  order_id: string;
  payment_status: string;
  payment_amount: number;
  payment_time?: string;
  payment_completion_time?: string;
  bank_reference?: string | null;
  payment_group?: string;
  payment_method?: Record<string, Record<string, unknown>>;
}

export const orderPayments = (orderId: string) => call<CfPayment[]>("GET", `/orders/${encodeURIComponent(orderId)}/payments`);

export interface CfRefund {
  cf_refund_id: string | number;
  refund_id: string;
  refund_status: string;
  refund_arn?: string | null;
  refund_speed?: { requested?: string; accepted?: string; processed?: string } | null;
}

/** Refund part of an order. `vendorId`: the site's vendor gives none of it (it comes out of WayTara's share), as the site was paid only what was used. */
export function createRefund(r: { orderId: string; refundId: string; amount: number; note: string; vendorId?: string; speed?: "STANDARD" | "INSTANT" }): Promise<CfRefund> {
  return call<CfRefund>(
    "POST",
    `/orders/${encodeURIComponent(r.orderId)}/refunds`,
    {
      refund_amount: r.amount,
      refund_id: r.refundId,
      refund_note: r.note.slice(0, 100),
      refund_speed: r.speed ?? "STANDARD",
      ...(r.vendorId ? { refund_splits: [{ vendor_id: r.vendorId, amount: 0 }] } : {}),
    },
    r.refundId,
  );
}

/** Easy Split after payment: the site's share of an order to its vendor account (once per order; Cashfree needs 2 minutes after the payment). */
export const splitAfterPayment = (orderId: string, vendorId: string, amount: number) =>
  call<{ status?: string; message?: string }>("POST", `/easy-split/orders/${encodeURIComponent(orderId)}/split`, { split: [{ vendor_id: vendorId, amount }], disable_split: true });

/** Easy Split vendor adjustment: credit a site's vendor account with its share of charges paid from wallets (paid out with its next settlement).
 *  `adjustmentId` is a number unique per credit, so a retry after a lost answer is refused as a duplicate. Wallet money is test money until
 *  charge_platform.wallet_live is on, so this runs only after that: check the request against Cashfree's current docs before switching on. */
export const vendorCredit = (vendorId: string, adjustmentId: number, amount: number, remarks: string) =>
  call<{ status?: string; message?: string }>(
    "POST",
    `/easy-split/vendors/${encodeURIComponent(vendorId)}/adjustment`,
    { vendor_id: vendorId, adjustment_id: adjustmentId, amount, type: "CREDIT", remarks: remarks.slice(0, 100) },
    `ADJ${adjustmentId}`,
  );

/** A payment method as one word and its non-secret details (UPI handle, card network and last digits, bank). */
export function methodOf(pm: CfPayment["payment_method"] | undefined): { method: string | null; detail: { [k: string]: Json } | null } {
  if (!pm || typeof pm !== "object") return { method: null, detail: null };
  const [kind, raw] = Object.entries(pm)[0] ?? [];
  if (!kind || !raw) return { method: null, detail: null };
  const pick = (keys: string[]): { [k: string]: Json } =>
    Object.fromEntries(keys.filter((k) => ["string", "number", "boolean"].includes(typeof raw[k]) && raw[k] !== "").map((k) => [k, raw[k] as Json]));
  if (kind === "card") return { method: "card", detail: pick(["card_network", "card_type", "card_bank_name", "card_number", "channel"]) };
  if (kind === "upi") return { method: "upi", detail: pick(["upi_id", "upi_instrument", "channel"]) };
  if (kind === "netbanking") return { method: "netbanking", detail: pick(["netbanking_bank_name", "netbanking_bank_code", "channel"]) };
  if (kind === "app") return { method: "wallet", detail: pick(["provider", "channel"]) };
  return { method: kind, detail: pick(["channel", "provider"]) };
}

/** Cashfree's webhook signature: base64(HMAC-SHA256(secret, timestamp + raw body)). */
export function webhookSignatureOk(rawBody: string, timestamp: string | null, signature: string | null, secret = cashfreeConfig()?.secret): boolean {
  if (!timestamp || !signature || !secret) return false;
  const want = createHmac("sha256", secret).update(timestamp + rawBody).digest("base64");
  const a = Buffer.from(want);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
