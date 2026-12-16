import { describe, expect, it } from "vitest";
import { kwhFor, typeKey } from "./chargers";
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
