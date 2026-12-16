import type { ChargeHistory } from "@/lib/charge/driver";

// Reading the driver's history (charge_history): a charge's payment, what it cost and how, and the words for its states. Used by the screens
// and by the PDF on the server, so nothing here is client-only.

export type HistCharge = ChargeHistory["charges"][number];
export type HistPayment = ChargeHistory["payments"][number];

export const SOURCE_TEXT: Record<string, string> = { access: "Registered number", free: "Free allowance", paid: "Paid", wallet: "Wallet", family: "Family" };
export const REFUND_TEXT: Record<string, string> = {
  SUCCESS: "Refunded",
  PENDING: "Refund on the way",
  ONHOLD: "Refund on hold",
  CANCELLED: "Refund cancelled",
  FAILED: "Refund failed",
  TEST: "Test, nothing collected",
};

export function paymentOf(c: HistCharge, payments: HistPayment[]): HistPayment | null {
  return c.payment_id ? (payments.find((p) => p.id === c.payment_id) ?? null) : null;
}

export type Bill = { kind: "paid" | "statement" | "test" | "free" | "wallet" | "family"; amount: number | null };

/** What a charge cost the driver: paid (what was used of the payment), billed by the site on its statement, taken from a wallet (once
 *  settled; maybe the family owner's), on a family account, a test, or free. */
export function chargeBill(c: HistCharge, payments: HistPayment[]): Bill {
  if (c.source === "wallet") return { kind: "wallet", amount: c.amount_used };
  if (c.source === "family") return { kind: "family", amount: null };
  const p = paymentOf(c, payments);
  if (p) {
    if (p.is_test) return { kind: "test", amount: 0 };
    const used = p.amount_used ?? (c.kwh !== null && p.price_per_kwh !== null ? Math.round(c.kwh * p.price_per_kwh * 100) / 100 : null);
    return { kind: "paid", amount: used };
  }
  if (c.billing === "statement" && c.statement_price !== null && c.kwh !== null) return { kind: "statement", amount: Math.round(c.kwh * c.statement_price * 100) / 100 };
  return { kind: "free", amount: null };
}

/** Money the driver paid for this charge (0 for tests, statements and free charging). */
export function chargeCost(c: HistCharge, payments: HistPayment[]): number | null {
  const b = chargeBill(c, payments);
  return b.kind === "paid" || (b.kind === "wallet" && !c.on_account_of) ? b.amount : null;
}

/** The GST inside what the driver paid ("₹19.77 (18%)"), and who sold it ("Phoenix Mall · GSTIN 33…"); null when there is nothing to say. */
export const gstText = (c: HistCharge, money: (n: number) => string) => (c.gst_amount && c.gst_pct ? `${money(c.gst_amount)} (${c.gst_pct}%)` : null);
export const sellerText = (c: HistCharge) => (c.seller_name ? [c.seller_name, c.gstin ? `GSTIN ${c.gstin}` : null].filter(Boolean).join(" · ") : null);

/** The bill in a few words; `money` formats rupees (the screens use ₹, the PDF "Rs."). */
export function billText(b: Bill, c: HistCharge, money: (n: number) => string): string {
  switch (b.kind) {
    case "paid":
      return b.amount !== null ? money(b.amount) : "Paid";
    case "statement":
      return `${money(b.amount ?? 0)} billed`;
    case "test":
      return "Test";
    case "wallet":
      return b.amount !== null ? `${money(b.amount)}${c.on_account_of ? " · family wallet" : ""}` : c.on_account_of ? "Family wallet" : "From wallet";
    case "family":
      return "Family";
    default:
      return "Free";
  }
}

export function paymentState(p: HistPayment): string {
  if (p.kind === "topup") {
    if (p.is_test) return p.status === "done" ? "Test money · taken out" : "Test money";
    if (p.status === "failed" || p.status === "expired") return "Not paid";
    if (p.status === "created") return "Waiting for payment";
    if (p.status === "paid") return "Balance · in use";
    if (p.refund_amount && p.refund_amount > 0) return REFUND_TEXT[p.refund_status ?? ""] ?? "Refund on the way";
    return "Balance used up";
  }
  if (p.is_test) return p.kwh_delivered === null ? "Test · ready" : "Test · nothing collected";
  if (p.status === "failed" || p.status === "expired") return "Not paid";
  if (p.status === "created") return "Waiting for payment";
  if (p.status === "paid") return p.kwh_delivered === null ? "Paid · ready to charge" : "Paid · settling";
  if (p.refund_amount && p.refund_amount > 0) return REFUND_TEXT[p.refund_status ?? ""] ?? "Refund on the way";
  return "Settled";
}

export function methodText(p: HistPayment): string | null {
  if (!p.payment_method) return null;
  const extra = Object.values(p.method_detail ?? {}).filter((x): x is string => typeof x === "string").slice(0, 2);
  return [p.payment_method.toUpperCase(), ...extra].join(" · ");
}

const IST = "Asia/Kolkata";
export const dateTimeText = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { timeZone: IST, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "–";
export const dayText = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: IST, weekday: "short", day: "numeric", month: "short" });
export const timeText = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: IST, hour: "numeric", minute: "2-digit" });
