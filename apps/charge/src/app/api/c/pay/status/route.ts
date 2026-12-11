import { NextRequest, NextResponse } from "next/server";
import { methodOf, orderPayments } from "@/lib/charge/cashfree";
import { driverDb, driverToken } from "@/lib/charge/driver";

// After the payment page: whether the driver's order is paid. When the webhook has not come in yet, Cashfree is asked directly.
export async function GET(req: NextRequest) {
  const orderId = req.nextUrl.searchParams.get("order") ?? "";
  if (!/^WT[CB][0-9A-Z]{10,40}$/.test(orderId)) return NextResponse.json({ error: "Unknown payment." }, { status: 400 });
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const db = driverDb();
  const { data: me } = await db.rpc("charge_history", { p_token: token });
  const phone = (me as unknown as { phone?: string } | null)?.phone;
  const { data: row } = await db.from("charge_payments").select("id, order_id, status, phone, amount, kwh_bought").eq("order_id", orderId).maybeSingle();
  const p = row as unknown as { id: string; status: string; phone: string; amount: number; kwh_bought: number } | null;
  if (!p || p.phone !== phone) return NextResponse.json({ error: "Unknown payment." }, { status: 404 });
  if (p.status === "created") {
    try {
      const pays = await orderPayments(orderId);
      const ok = pays.find((x) => x.payment_status === "SUCCESS");
      if (ok) {
        const m = methodOf(ok.payment_method);
        await db.rpc("charge_payment_paid", {
          p_order_id: orderId,
          p_amount: Number(ok.payment_amount),
          p_cf_payment_id: String(ok.cf_payment_id),
          p_method: m.method,
          p_detail: m.detail,
          p_bank_reference: ok.bank_reference ?? null,
          p_paid_at: ok.payment_time ?? null,
        });
        return NextResponse.json({ id: p.id, status: "paid", amount: p.amount, kwh: p.kwh_bought });
      }
      const last = pays[0]?.payment_status;
      if (last === "FAILED" || last === "USER_DROPPED" || last === "CANCELLED") return NextResponse.json({ id: p.id, status: "failed" });
    } catch {
      /* not known yet */
    }
  }
  return NextResponse.json({ id: p.id, status: p.status, amount: p.amount, kwh: p.kwh_bought });
}
