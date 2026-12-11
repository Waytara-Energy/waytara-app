import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@waytara/supabase/service-role", () => ({ createServiceRoleClient: () => ({}) }));

const { collectWindow, payoutBatches } = await import("./settle");

describe("payoutBatches", () => {
  it("adds up each site's shares and keeps back totals under ₹10", () => {
    const b = payoutBatches([
      { pass_id: "b", vendor_id: "v1", amount: 6.4, attempts: 0 },
      { pass_id: "a", vendor_id: "v1", amount: 3.6, attempts: 0 },
      { pass_id: "c", vendor_id: "v2", amount: 9.99, attempts: 0 },
    ]);
    expect(b).toEqual([{ vendorId: "v1", amount: 10, passes: ["a", "b"] }]);
  });
});

describe("collectWindow", () => {
  it("raises AutoPay debits for tomorrow until 20:59 IST only", () => {
    expect(collectWindow(new Date("2026-12-11T15:29:00Z"))).toEqual({ date: "2026-12-12", open: true }); // 20:59 IST
    expect(collectWindow(new Date("2026-12-11T15:30:00Z"))).toEqual({ date: "2026-12-12", open: false }); // 21:00 IST
    expect(collectWindow(new Date("2026-12-11T19:00:00Z"))).toEqual({ date: "2026-12-13", open: true }); // 00:30 IST next day
  });
});
