import { describe, expect, it } from "vitest";
import { amountFor, gstInside, kwhFor, rupeeText, settlePaidCharge } from "./money";

describe("settlePaidCharge", () => {
  it("charges what was used, gives the site its share and refunds the rest", () => {
    expect(settlePaidCharge({ amount: 200, pricePerKwh: 20, kwhDelivered: 6.25, feePct: 10 })).toEqual({ kwh: 6.25, used: 125, siteAmount: 112.5, feeAmount: 12.5, gatewayAmount: 0, cashbackAmount: 0, refund: 75 });
  });
  it("never charges more than was paid (the charger ran a little over)", () => {
    expect(settlePaidCharge({ amount: 100, pricePerKwh: 20, kwhDelivered: 5.08, feePct: 0 })).toEqual({ kwh: 5.08, used: 100, siteAmount: 100, feeAmount: 0, gatewayAmount: 0, cashbackAmount: 0, refund: 0 });
  });
  it("refunds everything when the charge never started", () => {
    expect(settlePaidCharge({ amount: 150, pricePerKwh: 18, kwhDelivered: null, feePct: 5 })).toEqual({ kwh: 0, used: 0, siteAmount: 0, feeAmount: 0, gatewayAmount: 0, cashbackAmount: 0, refund: 150 });
  });
  it("keeps a refund under ₹1 with the used amount", () => {
    const s = settlePaidCharge({ amount: 100, pricePerKwh: 20, kwhDelivered: 4.98, feePct: 10 });
    expect(s.refund).toBe(0);
    expect(s.used).toBe(100);
    expect(s.siteAmount + s.feeAmount).toBe(100);
  });
  it("adds up to the paisa", () => {
    const s = settlePaidCharge({ amount: 333.33, pricePerKwh: 17.5, kwhDelivered: 7.777, feePct: 7.5 });
    expect(Math.round((s.used + s.refund) * 100)).toBe(33333);
    expect(Math.round((s.siteAmount + s.feeAmount) * 100)).toBe(Math.round(s.used * 100));
  });
});

describe("Cashfree's charge and cashback", () => {
  const all = (s: ReturnType<typeof settlePaidCharge>) => Math.round((s.siteAmount + s.feeAmount + s.gatewayAmount + s.cashbackAmount) * 100);
  it("takes Cashfree's charge on the whole payment out of the site's share and sends the cashback back with the refund", () => {
    const s = settlePaidCharge({ amount: 236, pricePerKwh: 23.6, kwhDelivered: 8, feePct: 0, gatewayPct: 2.36, cashbackPct: 10, cashbackMax: 5 });
    expect(s).toEqual({ kwh: 8, used: 188.8, siteAmount: 178.23, feeAmount: 0, gatewayAmount: 5.57, cashbackAmount: 5, refund: 52.2 });
    expect(all(s)).toBe(18880);
  });
  it("never takes more than the site earned", () => {
    const s = settlePaidCharge({ amount: 1000, pricePerKwh: 20, kwhDelivered: 0.5, feePct: 10, gatewayPct: 2.36, cashbackPct: 50 });
    expect(s).toMatchObject({ used: 10, feeAmount: 1, gatewayAmount: 9, cashbackAmount: 0, siteAmount: 0, refund: 990 });
  });
  it("takes nothing when the charge never started", () => {
    expect(settlePaidCharge({ amount: 150, pricePerKwh: 18, kwhDelivered: null, feePct: 5, gatewayPct: 2.36, cashbackPct: 10 })).toMatchObject({ used: 0, gatewayAmount: 0, cashbackAmount: 0, refund: 150 });
  });
  it("sends a cashback of ₹1 or more when nothing else is left, and drops a smaller one", () => {
    expect(settlePaidCharge({ amount: 100, pricePerKwh: 20, kwhDelivered: 5, feePct: 0, cashbackPct: 5 })).toMatchObject({ used: 100, cashbackAmount: 5, refund: 5, siteAmount: 95 });
    expect(settlePaidCharge({ amount: 15, pricePerKwh: 15, kwhDelivered: 1, feePct: 0, cashbackPct: 5 })).toMatchObject({ used: 15, cashbackAmount: 0, refund: 0, siteAmount: 15 });
  });
});

describe("money helpers", () => {
  it("converts kWh and rupees at a price", () => {
    expect(amountFor(7.5, 18)).toBe(135);
    expect(kwhFor(100, 18)).toBe(5.556);
  });
  it("finds the GST inside an amount", () => {
    expect(gstInside(118, 18)).toBe(18);
    expect(gstInside(118, null)).toBe(0);
  });
  it("writes rupees", () => {
    expect(rupeeText(1250)).toBe("₹1,250");
    expect(rupeeText(12.5)).toBe("₹12.50");
    expect(rupeeText(null)).toBe("–");
  });
});
