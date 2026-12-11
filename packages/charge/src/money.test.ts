import { describe, expect, it } from "vitest";
import { amountFor, kwhFor, rupeeText, settlePaidCharge } from "./money";

describe("settlePaidCharge", () => {
  it("charges what was used, gives the site its share and refunds the rest", () => {
    expect(settlePaidCharge({ amount: 200, pricePerKwh: 20, kwhDelivered: 6.25, feePct: 10 })).toEqual({ kwh: 6.25, used: 125, siteAmount: 112.5, feeAmount: 12.5, refund: 75 });
  });
  it("never charges more than was paid (the charger ran a little over)", () => {
    expect(settlePaidCharge({ amount: 100, pricePerKwh: 20, kwhDelivered: 5.08, feePct: 0 })).toEqual({ kwh: 5.08, used: 100, siteAmount: 100, feeAmount: 0, refund: 0 });
  });
  it("refunds everything when the charge never started", () => {
    expect(settlePaidCharge({ amount: 150, pricePerKwh: 18, kwhDelivered: null, feePct: 5 })).toEqual({ kwh: 0, used: 0, siteAmount: 0, feeAmount: 0, refund: 150 });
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

describe("money helpers", () => {
  it("converts kWh and rupees at a price", () => {
    expect(amountFor(7.5, 18)).toBe(135);
    expect(kwhFor(100, 18)).toBe(5.556);
  });
  it("writes rupees", () => {
    expect(rupeeText(1250)).toBe("₹1,250");
    expect(rupeeText(12.5)).toBe("₹12.50");
    expect(rupeeText(null)).toBe("–");
  });
});
