import { describe, expect, it } from "vitest";
import { amountTotals, pressKey } from "./amount-entry";

describe("keypad", () => {
  it("types rupees with two decimals and kWh with one", () => {
    const type = (keys: string[], by: "amount" | "kwh") => keys.reduce((v, k) => pressKey(v, k, by), "");
    expect(type(["0", "2", "0", "0"], "amount")).toBe("200");
    expect(type([".", "5"], "kwh")).toBe("0.5");
    expect(type(["1", ".", "2", "5", "9"], "amount")).toBe("1.25");
    expect(type(["1", ".", "2", "5"], "kwh")).toBe("1.2");
    expect(type(["1", "2", "3", "4", "5", "6"], "amount")).toBe("12345");
    expect(type(["9", ".", "."], "amount")).toBe("9.");
    expect(pressKey("12", "back", "amount")).toBe("1");
  });
  it("works out kWh for an amount", () => {
    expect(amountTotals({ by: "amount", value: "200" }, 15)).toMatchObject({ valid: true });
    expect(amountTotals({ by: "amount", value: "5" }, 15).valid).toBe(false);
  });
});
