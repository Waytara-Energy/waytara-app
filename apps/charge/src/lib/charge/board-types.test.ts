import { describe, expect, it } from "vitest";
import { kwText, minutesChip, minutesLeft, minutesText } from "./board-types";

describe("minutesLeft", () => {
  it("uses the power the car draws now", () => {
    expect(minutesLeft({ targetKwh: 10, kwh: 4, kw: 6, ratedKw: 7.4 })).toBe(60);
  });
  it("falls back to 90 % of the rating before the first reading", () => {
    expect(minutesLeft({ targetKwh: 10, kwh: 0, kw: null, ratedKw: 7.4 })).toBe(Math.round((10 / 6.66) * 60));
  });
  it("has no answer without a target or any power figure", () => {
    expect(minutesLeft({ targetKwh: null, kwh: 2, kw: 7, ratedKw: 7.4 })).toBeNull();
    expect(minutesLeft({ targetKwh: 10, kwh: 2, kw: null, ratedKw: null })).toBeNull();
  });
  it("is 0 at the target and never below 1 before it", () => {
    expect(minutesLeft({ targetKwh: 10, kwh: 10, kw: 7, ratedKw: 7.4 })).toBe(0);
    expect(minutesLeft({ targetKwh: 10, kwh: 9.9, kw: 50, ratedKw: 50 })).toBe(1);
  });
});

describe("text", () => {
  it("writes minutes and power", () => {
    expect(minutesText(45)).toBe("45 min");
    expect(minutesText(80)).toBe("1 h 20 min");
    expect(minutesText(180)).toBe("3 h");
    expect(minutesChip(80)).toBe("1h 20m");
    expect(kwText(7.4)).toBe("7.4 kW");
    expect(kwText(50)).toBe("50 kW");
  });
});
