import { describe, expect, it } from "vitest";
import { findChargers, kwhFor, typeKey } from "./chargers";
import { billedKwh, billOf, gstIn, minutesFor, minutesText, rupees } from "./money";
import { findVehicles } from "./vehicles";

describe("amount", () => {
  it("gives the kWh for the rupees, never rounded up", () => {
    expect(kwhFor(500, 15)).toBe(33.3);
    expect(kwhFor(100, 16.2)).toBe(6.1);
    expect(kwhFor(45, 15)).toBe(3);
  });
  it("types like a calculator with two decimals and a ceiling", () => {
    expect(["5", "0", "0"].reduce(typeKey, "")).toBe("500");
    expect([".", "5"].reduce(typeKey, "")).toBe("0.5");
    expect(typeKey("1.25", "9")).toBe("1.25");
    expect(typeKey("1.2", ".")).toBe("1.2");
    expect(typeKey("10000", "0")).toBe("10000");
    expect(typeKey("5", "del")).toBe("");
  });
});

describe("vehicle search", () => {
  it("finds by brand, model or both, however it is typed", () => {
    expect(findVehicles("nexon", null)).toEqual([{ brand: "Tata", model: "Nexon EV" }]);
    expect(findVehicles("tata punch", null)).toHaveLength(1);
    expect(findVehicles("ipace", null)[0].model).toBe("I-Pace");
    expect(findVehicles("", "Kia")).toHaveLength(3);
    expect(findVehicles("zzz", null)).toHaveLength(0);
  });
});

describe("money of a charge", () => {
  it("writes rupees the Indian way", () => {
    expect([0, 15, 16.2, 1500, 123456.5, 1234567, -40].map(rupees)).toEqual(["₹0", "₹15", "₹16.20", "₹1,500", "₹1,23,456.50", "₹12,34,567", "-₹40"]);
  });
  it("gives back what was not used, never charging more than was paid", () => {
    expect(billOf(500, 12.4, 15)).toEqual({ cost: 186, back: 314 });
    expect(billOf(500, 33.34, 15)).toEqual({ cost: 500, back: 0 });
    expect(billOf(100, 0, 15)).toEqual({ cost: 0, back: 100 });
  });
  it("bills the kWh that the receipt prints", () => {
    expect([6.1111, 33.3333, 12.4, 0.29].map(billedKwh)).toEqual([6.11, 33.33, 12.4, 0.29]);
    expect(billOf(500, billedKwh(6.1111), 15).cost).toBe(91.65);
  });
  it("finds the GST inside a price, and the time", () => {
    expect(gstIn(118)).toBe(18);
    expect(minutesFor(7.4, 7.4)).toBe(60);
    expect([5, 60, 271].map(minutesText)).toEqual(["5 min", "1 h", "4 h 31 min"]);
  });
});

describe("charger search", () => {
  it("finds by words and filters, nearest first", () => {
    expect(findChargers("", []).map((c) => c.km)).toEqual([1.6, 2.1, 2.4, 3.8, 4.3]);
    expect(findChargers("waytara zev", []).map((c) => c.id)).toEqual(["office"]);
    expect(findChargers("", ["free", "fast"]).map((c) => c.id)).toEqual(["hub"]);
    expect(findChargers("", ["mine"]).map((c) => c.id)).toEqual(["home"]);
  });
});
