import { describe, expect, it } from "vitest";
import { clockText, facilitiesOf, GSTIN_RE, hoursText } from "./place";

describe("place", () => {
  it("writes hours", () => {
    expect(clockText("00:00")).toBe("12 am");
    expect(clockText("12:05")).toBe("12:05 pm");
    expect(hoursText("09:30", "22:00")).toBe("9:30 am to 10 pm");
    expect(hoursText(null, null)).toBe("Open all day");
  });
  it("keeps only known facilities", () => {
    expect(facilitiesOf(["wifi", "cafe", "helipad"]).map((f) => f.id)).toEqual(["cafe", "wifi"]);
    expect(facilitiesOf(null)).toEqual([]);
  });
  it("knows a GST number", () => {
    expect(GSTIN_RE.test("33ABCDE1234F1Z5")).toBe(true);
    expect(GSTIN_RE.test("33ABCDE1234F1X5")).toBe(false);
  });
});
