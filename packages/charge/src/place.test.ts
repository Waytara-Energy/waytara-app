import { describe, expect, it } from "vitest";
import { clockText, codeText, facilitiesOf, GSTIN_RE, hoursText, plugText, readCode, weekText } from "./place";

describe("place", () => {
  it("writes hours", () => {
    expect(clockText("00:00")).toBe("12 am");
    expect(clockText("12:05")).toBe("12:05 pm");
    expect(hoursText("09:30", "22:00")).toBe("9:30 am to 10 pm");
    expect(hoursText(null, null)).toBe("Open all day");
  });
  it("writes the weekend only when it is different", () => {
    const h = { open_from: "09:00", open_to: "22:00" };
    expect(weekText(h)).toBe("9 am to 10 pm");
    expect(weekText({ ...h, weekend: "same" })).toBe("9 am to 10 pm");
    expect(weekText({ ...h, weekend: "hours", weekend_from: "09:00", weekend_to: "22:00" })).toBe("9 am to 10 pm");
    expect(weekText({ ...h, weekend: "hours", weekend_from: "10:00", weekend_to: "18:00" })).toBe("9 am to 10 pm, weekends 10 am to 6 pm");
    expect(weekText({ ...h, weekend: "all_day" })).toBe("9 am to 10 pm, weekends open all day");
    expect(weekText({ open_from: null, open_to: null, weekend: "closed" })).toBe("Open all day, closed on weekends");
  });
  it("writes the plug and reads the number under the QR code", () => {
    expect(plugText({ plug: "type2", connectors: 1 })).toBe("1 Type 2 connector");
    expect(plugText({ plug: "ccs2", connectors: 2 })).toBe("2 CCS2 connectors");
    expect(plugText({ plug: "socket_16a", connectors: 1 })).toBe("16 A socket");
    expect(plugText({ plug: null, connectors: 1 })).toBeNull();
    expect(codeText("482913")).toBe("482 913");
    expect(readCode(" 482 913 ")).toBe("482913");
    expect(readCode("Bay 1")).toBeNull();
    expect(readCode("1234567")).toBeNull();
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
