import { describe, expect, it } from "vitest";
import { liveText } from "./live-text";

const base = { site: "WayTara Office", kwh: 4.25, price: 17, paid: 0, free: false, target: null };

describe("the live charging card", () => {
  it("shows kWh, money, power and the site, and no progress without a target", () => {
    expect(liveText({ ...base, kw: 7.2 })).toEqual({ title: "Charging · 4.25 kWh", text: "₹72.25 · 7.2 kW · WayTara Office", chip: "4.25 kWh", progress: -1 });
  });
  it("fills toward the target, and never takes more than was paid", () => {
    const t = liveText({ ...base, kwh: 12, paid: 170, target: 10 });
    expect(t.title).toBe("Charging · 12.00 of 10.00 kWh");
    expect(t.progress).toBe(100);
    expect(t.text.startsWith("₹170")).toBe(true);
    expect(liveText({ ...base, kwh: 2.5, target: 10 }).progress).toBe(25);
  });
  it("says free, offline and starting", () => {
    expect(liveText({ ...base, free: true }).text).toBe("Free · WayTara Office");
    expect(liveText({ ...base, lost: true }).text).toBe("₹72.25 · Charger offline, the numbers catch up");
    expect(liveText({ ...base, starting: true })).toMatchObject({ title: "Starting your charge", progress: -1 });
  });
});
