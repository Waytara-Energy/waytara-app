import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { methodOf, webhookSignatureOk } = await import("./cashfree");

describe("webhookSignatureOk", () => {
  const body = '{"type":"PAYMENT_SUCCESS_WEBHOOK","data":{"order":{"order_id":"WTC2612110000AAAA"}}}';
  const ts = "1765440000";
  const sig = createHmac("sha256", "s3cret").update(ts + body).digest("base64");
  it("accepts Cashfree's signature over timestamp + raw body", () => {
    expect(webhookSignatureOk(body, ts, sig, "s3cret")).toBe(true);
  });
  it("refuses a changed body, another timestamp, a missing header or another secret", () => {
    expect(webhookSignatureOk(body.replace("WTC", "XTC"), ts, sig, "s3cret")).toBe(false);
    expect(webhookSignatureOk(body, "1765440001", sig, "s3cret")).toBe(false);
    expect(webhookSignatureOk(body, null, sig, "s3cret")).toBe(false);
    expect(webhookSignatureOk(body, ts, sig, "other")).toBe(false);
  });
});

describe("methodOf", () => {
  it("keeps the method and its non-secret details only", () => {
    expect(methodOf({ upi: { channel: "collect", upi_id: "a@okaxis", upi_instrument: null } })).toEqual({ method: "upi", detail: { channel: "collect", upi_id: "a@okaxis" } });
    expect(methodOf({ card: { card_number: "XXXXXXXXXXXX1111", card_network: "visa", card_type: "credit_card", card_bank_name: "HDFC", cvv: "x" } })).toEqual({
      method: "card",
      detail: { card_number: "XXXXXXXXXXXX1111", card_network: "visa", card_type: "credit_card", card_bank_name: "HDFC" },
    });
    expect(methodOf({ app: { provider: "paytm", channel: "link" } }).method).toBe("wallet");
    expect(methodOf(undefined)).toEqual({ method: null, detail: null });
  });
});
