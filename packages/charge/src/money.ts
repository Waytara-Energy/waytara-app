// Money for paid charging, kept to whole paise. Client-safe.

export const paise = (rupees: number) => Math.round(rupees * 100);
export const rupees = (p: number) => Math.round(p) / 100;

export const rupeeText = (v: number | null | undefined) =>
  v === null || v === undefined || !Number.isFinite(v) ? "–" : `₹${v.toLocaleString("en-IN", { minimumFractionDigits: v % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;

/**
 * After a paid charge: what the driver used (kWh delivered at the price, never more than they paid) and where every rupee goes.
 * used = the site's share + WayTara's fee + Cashfree's charge + cashback, and paid = used + what was not used.
 * Cashfree charges for the whole payment, so its charge is on what was paid and comes out of the site's share (never below 0: the rest is WayTara's cost).
 * Cashback is paid by the site and goes back with the refund (`refund` = not used + cashback). A refund under ₹1 cannot be sent (Cashfree's minimum): the
 * unused paise stay with the used amount and there is no cashback, so the sums still add up.
 */
export function settlePaidCharge(a: {
  amount: number;
  pricePerKwh: number;
  kwhDelivered: number | null;
  feePct: number;
  /** Cashfree's charge with its GST, % of the payment */
  gatewayPct?: number | null;
  cashbackPct?: number | null;
  /** ₹, the most one charge gives back */
  cashbackMax?: number | null;
}): {
  kwh: number;
  used: number;
  siteAmount: number;
  feeAmount: number;
  gatewayAmount: number;
  cashbackAmount: number;
  refund: number;
} {
  const paid = paise(a.amount);
  const kwh = Math.max(0, a.kwhDelivered ?? 0);
  const split = (used: number, withCashback: boolean) => {
    const fee = Math.round((used * Math.max(0, Math.min(50, a.feePct))) / 100);
    const gateway = Math.min(used - fee, Math.round((paid * Math.max(0, a.gatewayPct ?? 0)) / 100));
    const back = withCashback ? Math.min(used - fee - gateway, Math.round((used * Math.max(0, a.cashbackPct ?? 0)) / 100), paise(a.cashbackMax ?? 1000)) : 0;
    return { fee, gateway, back };
  };
  let used = Math.min(paid, paise(kwh * a.pricePerKwh));
  let s = split(used, true);
  if (paid - used + s.back < 100) {
    used = paid;
    s = split(used, false);
  }
  return {
    kwh: Math.round(kwh * 1000) / 1000,
    used: rupees(used),
    siteAmount: rupees(used - s.fee - s.gateway - s.back),
    feeAmount: rupees(s.fee),
    gatewayAmount: rupees(s.gateway),
    cashbackAmount: rupees(s.back),
    refund: rupees(paid - used + s.back),
  };
}

/** The GST inside a price or an amount that includes it. */
export const gstInside = (amount: number, gstPct: number | null) => (gstPct ? Math.round((amount - (amount * 100) / (100 + gstPct)) * 100) / 100 : 0);

/** kWh for an amount at a price, and the amount for kWh (both as the database rounds them). */
export const kwhFor = (amount: number, price: number) => Math.round((amount / price) * 1000) / 1000;
export const amountFor = (kwh: number, price: number) => Math.round(kwh * price * 100) / 100;
