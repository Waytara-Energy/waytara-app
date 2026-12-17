import { describe, expect, it } from "vitest";
import { backText, istMoment, istParts, overdue, updateNow } from "./status";

const NOW = Date.parse("2026-12-17T19:00:00Z"); // 18 Dec, 00:30 in India

describe("status", () => {
  it("says when the charger is back, in India's days", () => {
    expect(backText("2026-12-18T12:30:00Z", NOW)).toBe("Back today, 6 pm");
    expect(backText("2026-12-19T04:30:00Z", NOW)).toBe("Back tomorrow, 10 am");
    expect(backText("2026-12-26T05:00:00Z", NOW)).toBe("Back on Sat 26 Dec, 10:30 am");
  });
  it("does not repeat a time that has passed", () => {
    expect(backText("2026-12-17T18:59:00Z", NOW)).toBeNull();
    expect(backText(null, NOW)).toBeNull();
    expect(overdue("2026-12-17T18:59:00Z", NOW)).toBe(true);
    expect(overdue(null, NOW)).toBe(false);
  });
  it("shows an update up to the end of its last day", () => {
    expect(updateNow("Gate 2 is closed", "2026-12-18", NOW)).toBe("Gate 2 is closed");
    expect(updateNow("Gate 2 is closed", "2026-12-17", NOW)).toBeNull();
    expect(updateNow("Gate 2 is closed", null, NOW)).toBe("Gate 2 is closed");
    expect(updateNow(null, null, NOW)).toBeNull();
  });
  it("takes a day and a time typed in India, and gives them back", () => {
    expect(istMoment("2026-12-19", "10:00")).toBe("2026-12-19T10:00:00+05:30");
    expect(istMoment("2026-12-19", "")).toBe("2026-12-19T09:00:00+05:30");
    expect(istMoment("", "10:00")).toBe("");
    expect(istParts("2026-12-19T04:30:00Z")).toEqual({ day: "2026-12-19", time: "10:00" });
    expect(istParts(null)).toEqual({ day: "", time: "" });
  });
});
