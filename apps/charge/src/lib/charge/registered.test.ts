import { describe, expect, it } from "vitest";
import { registeredNote, registeredTitle, registrations, type Registered } from "./registered";

const row = { site_id: "s", phone: "+911", charger_ids: ["a"], billing: "free", daily_kwh: "20", monthly_kwh: "600", after_limit: "pay" };
const c = (r: Partial<Registered>, price_now: number | null = 15) => ({
  price_now,
  registered: { family: false, billing: "free" as const, daily_kwh: null, monthly_kwh: null, after_limit: "stop" as const, ...r },
});

describe("registrations", () => {
  it("lists each charger once, the driver's own registration before the family owner's", () => {
    const m = registrations([{ ...row, phone: "+912", charger_ids: ["a", "b"], daily_kwh: 5 }, row], "+911");
    expect(m.get("a")).toEqual({ site_id: "s", family: false, billing: "free", daily_kwh: 20, monthly_kwh: 600, after_limit: "pay" });
    expect(m.get("b")).toMatchObject({ family: true, daily_kwh: 5 });
  });
});

describe("text", () => {
  it("says what is free and what comes after", () => {
    expect(registeredTitle(c({}))).toBe("Free for you");
    expect(registeredNote(c({ daily_kwh: 20, monthly_kwh: 600, after_limit: "pay" }))).toBe("20 kWh a day, 600 kWh a month free, then ₹15/kWh");
    expect(registeredNote(c({ daily_kwh: 20 }))).toBe("20 kWh a day free");
    expect(registeredNote(c({}))).toBe("Your number is registered here");
  });
  it("keeps the price for a monthly bill and says nothing for other chargers", () => {
    expect(registeredTitle(c({ billing: "statement" }))).toBeNull();
    expect(registeredNote(c({ billing: "statement", daily_kwh: 8 }))).toBe("Billed monthly by the site, up to 8 kWh a day");
    expect(registeredTitle({ price_now: 15 })).toBeNull();
    expect(registeredNote({ price_now: 15 })).toBeNull();
  });
});
