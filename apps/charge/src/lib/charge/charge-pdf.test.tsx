import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { chargePdf } from "./charge-pdf";
import type { ChargeHistory } from "./driver";

const charge: ChargeHistory["charges"][number] = {
  id: "11111111-2222-3333-4444-555555555555",
  equipment_id: "b63f7d02-42d0-493b-a6e5-7620f4e94393",
  charger: "ZEV Point",
  site: "Waytara Office",
  started_at: "2026-12-11T10:00:00Z",
  ended_at: "2026-12-11T11:05:00Z",
  status: "done",
  stop_reason: "EnergyLimitReached",
  kwh: 8.4,
  source: "paid",
  payment_id: "p1",
  amount_used: 126,
  billing: null,
  statement_price: null,
  wallet_price: null,
  amount_held: null,
  kwh_held: null,
  settled_at: null,
  on_account_of: null,
};

const history: ChargeHistory = {
  phone: "+919999900001",
  charges: [charge],
  payments: [
    {
      id: "p1",
      order_id: "WTC261211ABCDEF123456",
      kind: "charge",
      site: "Waytara Office",
      charger: "ZEV Point",
      created_at: "2026-12-11T09:58:00Z",
      status: "settled",
      is_test: false,
      price_per_kwh: 15,
      kwh_bought: 10,
      amount: 150,
      payment_method: "upi",
      method_detail: { upi_id: "driver@upi" },
      bank_reference: "123456789012",
      cf_payment_id: "5114915",
      paid_at: "2026-12-11T09:59:00Z",
      kwh_delivered: 8.4,
      amount_used: 126,
      refund_amount: 24,
      refund_status: "SUCCESS",
      refund_arn: "ARN123",
      refund_id: "R1",
      refund_at: "2026-12-11T11:06:00Z",
      refund_done_at: "2026-12-11T11:20:00Z",
      for_phone: null,
    },
  ],
};

describe("chargePdf", () => {
  it("renders a PDF of a paid charge with its refund", async () => {
    const pdf = await chargePdf(charge, history);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(2_000);
  }, 30_000);

  it("renders a free charge without a payment", async () => {
    const pdf = await chargePdf({ ...charge, source: "free", payment_id: null, amount_used: null }, { ...history, payments: [] });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  }, 30_000);
});
