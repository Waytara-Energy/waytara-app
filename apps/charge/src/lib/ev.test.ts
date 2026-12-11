import { describe, expect, it } from "vitest";
import { chargerAvailability, durationText, kwhText } from "./ev";

describe("driver words", () => {
  it("kWh and durations", () => {
    expect(kwhText(6.83)).toBe("6.83 kWh");
    expect(kwhText(12.04)).toBe("12 kWh");
    expect(kwhText(null)).toBe("–");
    expect(durationText(45 * 60_000)).toBe("45 min");
    expect(durationText(80 * 60_000)).toBe("1 h 20 min");
  });
  it("availability", () => {
    expect(chargerAvailability({ online: true, status: "Preparing", open: false, openIsMine: false })).toBe("plugged");
    expect(chargerAvailability({ online: false, status: "Available", open: false, openIsMine: false })).toBe("offline");
    expect(chargerAvailability({ online: true, status: "Charging", open: true, openIsMine: true })).toBe("yours");
  });
});
