import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { CashfreeError, cancelSubscription, createSubscription, getSubscription, subscriptionAuth } from "@/lib/charge/cashfree";
import { dbMessage, driverDb, driverToken } from "@/lib/charge/driver";
import { publicOrigin } from "@/lib/public-origin";

// Pay as you go: the driver's UPI AutoPay mandate (Cashfree Subscriptions, ON_DEMAND).
// POST {max_amount}: make the mandate and return the UPI app links (or a page) to approve it in; GET: check its status with Cashfree;
// DELETE: switch pay as you go off (cancelled here at once, then at Cashfree).
const fail = (error: { code?: string; message?: string } | null, fallback: string) => {
  const m = dbMessage(error, fallback);
  return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
};

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { max_amount?: unknown };
  const max = typeof b.max_amount === "number" && Number.isFinite(b.max_amount) ? Math.round(b.max_amount) : null;
  if (max === null) return NextResponse.json({ error: "Choose a limit." }, { status: 400 });
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const db = driverDb();
  const { data, error } = await db.rpc("charge_mandate_begin", { p_token: token, p_max_amount: max });
  if (error || !data) return fail(error, "Could not set up pay as you go. Try again.");
  const m = data as unknown as { subscription_id: string; phone: string; name: string; email: string; max_amount: number };
  const origin = publicOrigin(await headers());
  try {
    const sub = await createSubscription({
      subscriptionId: m.subscription_id,
      name: m.name,
      email: m.email,
      phone: m.phone,
      maxAmount: Number(m.max_amount),
      returnUrl: `${origin}/wallet?mandate=${m.subscription_id}`,
      notifyUrl: `${origin}/api/webhooks/cashfree`,
    });
    await db.rpc("charge_mandate_update", {
      p_subscription_id: m.subscription_id,
      p_cf_subscription_id: String(sub.cf_subscription_id),
      p_session_id: sub.subscription_session_id ?? null,
      p_cf_status: sub.subscription_status ?? null,
      p_error: null,
    });
    if (!sub.subscription_session_id) throw new CashfreeError("No subscription session", 502, sub);
    const auth = await subscriptionAuth(m.subscription_id, sub.subscription_session_id, `${m.subscription_id}A`);
    const links = auth.data?.payload?.upiIntentData;
    const ios = /iPhone|iPad/i.test(req.headers.get("user-agent") ?? "");
    const set = (ios ? links?.iosAuthAppLinks : links?.androidAuthAppLinks) ?? links?.androidAuthAppLinks ?? {};
    const apps = { gpay: set.GPAY ?? null, phonepe: set.PHONEPE ?? null, paytm: set.PAYTM ?? null, bhim: set.BHIM ?? null, any: set.DEFAULT ?? null };
    return NextResponse.json({ subscription_id: m.subscription_id, apps, url: auth.data?.url ?? null });
  } catch (e) {
    console.error("[charge/mandate] create", e instanceof CashfreeError ? { status: e.status, body: e.body } : e);
    await db.rpc("charge_mandate_update", { p_subscription_id: m.subscription_id, p_cf_subscription_id: null, p_session_id: null, p_cf_status: "FAILED", p_error: String((e as Error).message).slice(0, 300) });
    return NextResponse.json({ error: "UPI AutoPay could not be set up right now. Try again later." }, { status: 502 });
  }
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  if (!id || !/^WTM[0-9a-f]{18}$/.test(id)) return NextResponse.json({ error: "No mandate." }, { status: 400 });
  // only the driver's own mandate
  const { data: prof } = await driverDb().rpc("charge_profile", { p_token: token });
  const mine = (prof as { mandate?: { subscription_id?: string } } | null)?.mandate?.subscription_id;
  if (mine !== id) return NextResponse.json({ error: "No mandate." }, { status: 404 });
  try {
    const s = await getSubscription(id);
    const { data } = await driverDb().rpc("charge_mandate_update", { p_subscription_id: id, p_cf_subscription_id: String(s.cf_subscription_id), p_session_id: null, p_cf_status: s.subscription_status, p_error: null });
    return NextResponse.json({ status: (data as { status?: string } | null)?.status ?? "pending" });
  } catch {
    return NextResponse.json({ status: "pending" });
  }
}

export async function DELETE() {
  const token = await driverToken();
  if (!token) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const { data, error } = await driverDb().rpc("charge_mandate_cancel", { p_token: token });
  if (error) return fail(error, "Could not switch pay as you go off. Try again.");
  const id = (data as { subscription_id?: string | null } | null)?.subscription_id;
  if (id)
    await cancelSubscription(id).catch((e) => console.error("[charge/mandate] cancel at Cashfree", e instanceof CashfreeError ? { status: e.status, body: e.body } : e));
  return NextResponse.json({ ok: true });
}
