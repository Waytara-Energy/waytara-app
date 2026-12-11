import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@waytara/supabase/service-role", () => ({ createServiceRoleClient: () => ({}) }));

import { adjustmentIdOf } from "./settle";

describe("adjustmentIdOf", () => {
  it("gives the same safe whole number for the same wallet charge", () => {
    const id = "f3a9c2d1-7b4e-4c1a-9e2f-0123456789ab";
    expect(adjustmentIdOf(id)).toBe(adjustmentIdOf(id));
    expect(Number.isSafeInteger(adjustmentIdOf(id))).toBe(true);
    expect(adjustmentIdOf("ffffffff-ffff-4fff-bfff-ffffffffffff")).toBeLessThan(2 ** 53);
  });

  it("differs between charges", () => {
    expect(adjustmentIdOf("00000000-0000-4000-8000-000000000001")).not.toBe(adjustmentIdOf("10000000-0000-4000-8000-000000000001"));
  });
});
