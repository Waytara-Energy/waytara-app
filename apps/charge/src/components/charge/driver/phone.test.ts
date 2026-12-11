import { describe, expect, it } from "vitest";
import { e164 } from "./phone-sign-in";

describe("e164", () => {
  it("reads Indian numbers the way people type them", () => {
    expect(e164("98765 43210")).toBe("+919876543210");
    expect(e164("098765-43210")).toBe("+919876543210");
    expect(e164("+91 98765 43210")).toBe("+919876543210");
    expect(e164("919876543210")).toBe("+919876543210");
    expect(e164("+447700900123")).toBe("+447700900123");
  });
  it("refuses what is not a mobile number", () => {
    expect(e164("12345")).toBeNull();
    expect(e164("5876543210")).toBeNull();
  });
});
