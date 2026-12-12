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

/** A UUID made from a text (the same text gives the same UUID): Cashfree's idempotency keys must be UUIDs. */
export function uuidFrom(text: string): string {
  const h = createHmac("sha256", "waytara-idempotency").update(text).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Easy Split: move money from WayTara's own (merchant) balance to a site's vendor balance, paid out with the vendor's next settlement
 *  (POST /easy-split/vendors/{id}/transfer, transfer_type ADJUSTMENT). Cashfree's minimum is ₹10, so the settle job adds a site's shares up
 *  first. `key` names the shares it pays (a retry with the same key is not paid twice). */
export const vendorTransfer = (vendorId: string, key: string, amount: number, remark: string) =>
  call<{ settlement_id?: number | string; balances?: Record<string, unknown> }>(
    "POST",
    `/easy-split/vendors/${encodeURIComponent(vendorId)}/transfer`,
    { transfer_from: "MERCHANT", transfer_type: "ADJUSTMENT", transfer_amount: amount, remark: remark.slice(0, 100), tags: { key: key.slice(0, 100) } },
    uuidFrom(`transfer:${key}`),
  );

/** UPI apps for one order (Order Pay, channel "link"): links that open Google Pay, PhonePe, Paytm, BHIM or any UPI app straight away.
 *  Needs "S2S payments" switched on for the merchant account by Cashfree; the app falls back to Cashfree's checkout page when it is not. */
export const orderUpiLinks = (paymentSessionId: string) =>
  call<{ cf_payment_id?: string | number; data?: { url?: string | null; payload?: Record<string, string> | null } }>("POST", "/orders/sessions", {
    payment_session_id: paymentSessionId,
    payment_method: { upi: { channel: "link" } },
  });

/** The same order as a UPI QR code (for a computer): a PNG data URL. */
export const orderUpiQr = (paymentSessionId: string) =>
  call<{ data?: { payload?: { qrcode?: string } | null } }>("POST", "/orders/sessions", {
    payment_session_id: paymentSessionId,
    payment_method: { upi: { channel: "qrcode" } },
  });

export interface CfSubscription {
  cf_subscription_id: string | number;
  subscription_id: string;
  subscription_status: string;
  subscription_session_id?: string;
}

/** Pay as you go: an ON_DEMAND UPI AutoPay mandate up to `maxAmount` a debit, for 10 years. ₹1 is taken to approve it and refunded. */
export const createSubscription = (o: { subscriptionId: string; name: string; email: string; phone: string; maxAmount: number; returnUrl: string; notifyUrl: string }) =>
  call<CfSubscription>(
    "POST",
    "/subscriptions",
    {
      subscription_id: o.subscriptionId,
      customer_details: { customer_name: o.name.slice(0, 100), customer_email: o.email, customer_phone: o.phone.replace(/^\+91/, "") },
      plan_details: { plan_name: "WayTara pay as you go", plan_type: "ON_DEMAND", plan_currency: "INR", plan_max_amount: o.maxAmount, plan_note: "EV charging used beyond the wallet" },
      authorization_details: { authorization_amount: 1, authorization_amount_refund: true, payment_methods: ["upi"] },
      subscription_meta: { return_url: o.returnUrl, notification_channel: ["SMS", "EMAIL"] },
      subscription_expiry_time: new Date(Date.now() + 10 * 365 * 86_400_000).toISOString(),
      subscription_tags: { psp_note: "WayTara EV charging" },
    },
    uuidFrom(`subscription:${o.subscriptionId}`),
  );

export const getSubscription = (subscriptionId: string) => call<CfSubscription>("GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`);

/** Approving the mandate: UPI app links (data.payload.upiIntentData) or a page to open (data.url). */
export const subscriptionAuth = (subscriptionId: string, sessionId: string, paymentId: string) =>
  call<{
    payment_status?: string;
    data?: { url?: string | null; payload?: { upiIntentData?: { androidAuthAppLinks?: Record<string, string>; iosAuthAppLinks?: Record<string, string> } } | null };
  }>(
    "POST",
    "/subscriptions/pay",
    { subscription_id: subscriptionId, subscription_session_id: sessionId, payment_id: paymentId, payment_type: "AUTH", payment_method: { upi: { channel: "link" } } },
    uuidFrom(`auth:${paymentId}`),
  );

/** Collect `amount` through an active mandate on `date` (YYYY-MM-DD, IST; UPI AutoPay notifies the payer before the debit). */
export const subscriptionCharge = (subscriptionId: string, paymentId: string, amount: number, date: string) =>
  call<{ cf_payment_id?: string | number; payment_status?: string }>(
    "POST",
    "/subscriptions/pay",
    {
      subscription_id: subscriptionId,
      payment_id: paymentId,
      payment_type: "CHARGE",
      payment_amount: amount,
      payment_schedule_date: `${date}T10:00:00+05:30`,
      payment_remarks: "WayTara EV charging",
    },
    uuidFrom(`charge:${paymentId}`),
  );

/** Cancel a mandate (Manage Subscription API; the request shape is to be checked against Cashfree's docs before going live). */
export const cancelSubscription = (subscriptionId: string) =>
  call<CfSubscription>("POST", `/subscriptions/${encodeURIComponent(subscriptionId)}/manage`, { subscription_id: subscriptionId, action: "CANCEL" });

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
