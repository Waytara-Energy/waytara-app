import { describe, expect, it } from "vitest";
import { color, pad, radius, setTheme, size, type } from "./tokens";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

const LOOKS = [["dark", "green"], ["dark", "sage"], ["light", "green"], ["light", "sage"]] as const;

describe.each(LOOKS)("design system, %s look, %s accent", (scheme, accent) => {
  it("keeps every text colour readable on a card (4.5:1)", () => {
    setTheme(scheme, accent);
    // a control inside a card is the hardest place text sits: the card with 10 % white (dark) or 5 % black (light) over it
    const control = scheme === "dark" ? "#292D2B" : "#F2F2F2";
    for (const t of [color.text, color.text2, color.text3, color.greenText, color.amber, color.red]) {
      expect(contrast(t, color.solid)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t, control)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("keeps the bold button text readable on the accent (3:1)", () => {
    setTheme(scheme, accent);
    expect(contrast(color.onGreen, color.green)).toBeGreaterThanOrEqual(3);
    expect(contrast(color.onGreen, color.greenTop)).toBeGreaterThanOrEqual(3);
  });
  it("follows Apple's smallest text and tap sizes, and nested corners share a centre", () => {
    for (const t of Object.values(type)) expect(t.fontSize).toBeGreaterThanOrEqual(11);
    for (const s of Object.values(size)) expect(s).toBeGreaterThanOrEqual(44);
    expect(radius.card - pad).toBe(radius.inner);
  });
});
