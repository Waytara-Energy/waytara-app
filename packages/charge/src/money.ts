// Money for paid charging, kept to whole paise. Client-safe.

export const paise = (rupees: number) => Math.round(rupees * 100);
export const rupees = (p: number) => Math.round(p) / 100;

export const rupeeText = (v: number | null | undefined) =>
  v === null || v === undefined || !Number.isFinite(v) ? "–" : `₹${v.toLocaleString("en-IN", { minimumFractionDigits: v % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;

/**
 * After a paid charge: what the driver used (kWh delivered at the price, never more than they paid), the site's share (used less WayTara's fee),
 * WayTara's fee, and the refund (paid less used). Cashfree's own fee is WayTara's cost, so it is not taken from the site. A refund under ₹1 is
 * not sent (Cashfree's minimum); it stays with the used amount so the sums still add up.
 */
export function settlePaidCharge(a: { amount: number; pricePerKwh: number; kwhDelivered: number | null; feePct: number }): {
  kwh: number;
  used: number;
  siteAmount: number;
  feeAmount: number;
  refund: number;
} {
  const paid = paise(a.amount);
  const kwh = Math.max(0, a.kwhDelivered ?? 0);
  let used = Math.min(paid, paise(kwh * a.pricePerKwh));
  let refund = paid - used;
  if (refund > 0 && refund < 100) {
    used = paid;
    refund = 0;
  }
  const fee = Math.round((used * Math.max(0, Math.min(50, a.feePct))) / 100);
  return { kwh: Math.round(kwh * 1000) / 1000, used: rupees(used), siteAmount: rupees(used - fee), feeAmount: rupees(fee), refund: rupees(refund) };
}

/** kWh for an amount at a price, and the amount for kWh (both as the database rounds them). */
export const kwhFor = (amount: number, price: number) => Math.round((amount / price) * 1000) / 1000;
export const amountFor = (kwh: number, price: number) => Math.round(kwh * price * 100) / 100;
