import { describe, expect, it, vi } from "vitest";

vi.mock("./client", () => ({ server: () => ({}) }));
vi.mock("@/ui/say", () => ({ say: () => {} }));

const { forTests: t } = await import("./manage");

// 18 Dec 2026, 15:00 in India
const NOW = Date.UTC(2026, 11, 18, 9, 30);

describe("management on the server: rows into screens", () => {
  it("shows a charger's state the way the owner thinks of it", () => {
    expect(t.statusOf({ down: "maintenance", status: "available" }, false, false)).toBe("maintenance");
    expect(t.statusOf({ down: "broken", status: "available" }, false, false)).toBe("fault");
    expect(t.statusOf({ status: "faulted" }, false, false)).toBe("fault");
    expect(t.statusOf({ status: "preparing" }, true, false)).toBe("charging");
    expect(t.statusOf({ status: "offline" }, false, false)).toBe("offline");
    expect(t.statusOf({ status: "available" }, false, true)).toBe("booked");
    expect(t.statusOf({ status: "available" }, false, false)).toBe("free");
  });

  it("says why a charger needs a look", () => {
    expect(t.noteOf({ down: "maintenance" }, NOW)).toBe("Turned off for maintenance");
    expect(t.noteOf({ status: "faulted", error_code: "GroundFailure" }, NOW)).toBe("The charger reports GroundFailure");
    expect(t.noteOf({ status: "offline", last_heard_at: new Date(NOW - 90 * 60_000).toISOString() }, NOW)).toBe("Last heard 2 h ago");
    expect(t.noteOf({ status: "available" }, NOW)).toBeUndefined();
  });

  it("turns price rules into billing and back", () => {
    expect(t.billingOf({ price_rule: "free" })).toEqual({ kind: "free" });
    expect(t.billingOf({ price_rule: "percent_off", price_value: "25" })).toEqual({ kind: "discount", pct: 25 });
    expect(t.billingOf({ price_rule: "monthly_bill", price_value: 14 })).toEqual({ kind: "bill", price: 14 });
    expect(t.ruleValue({ kind: "price", price: 12 })).toBe(12);
    expect(t.ruleValue({ kind: "usual" })).toBeNull();
  });

  it("keeps hidden numbers hidden and full ones as 10 digits", () => {
    expect(t.tenOf("+919999900050")).toBe("9999900050");
    expect(t.tenOf("+91 ••••• 00050")).toBe("•••••00050");
  });

  it("counts days left in India's calendar, and back to a time", () => {
    expect(t.daysLeft(null, NOW)).toBeNull();
    expect(t.daysLeft(new Date(t.dayStart(NOW) + 3 * 86_400_000 + 3_600_000).toISOString(), NOW)).toBe(3);
    const end = t.endOfDay(0, NOW)!;
    expect(new Date(Date.parse(end) + 330 * 60_000).toISOString().slice(0, 19)).toBe("2026-12-18T23:59:59");
    expect(t.daysLeft(t.endOfDay(7, NOW), NOW)).toBe(7);
    expect(new Date(t.monthStart(NOW) + 330 * 60_000).toISOString().slice(0, 10)).toBe("2026-12-01");
  });
});
