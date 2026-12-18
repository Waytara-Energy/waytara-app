// WayTara Charge payments: the one place that talks to Cashfree (Payment Gateway API 2025-01-01). Runs as a Supabase Edge Function on
// WayTara's own Supabase, at <supabase>/functions/v1/payments/<what>:
//
//   POST order     { purpose: "charge" | "topup", amount, charger?, back? }  signed in: a payment and its Cashfree order
//   POST upi       { payment_session_id, qr? }                                signed in: UPI app links, or a QR code for a computer
//   GET  status?order=<payment id>                                            signed in: paid / pending / failed / expired
//   POST webhook   Cashfree's messages (signed with the secret)
//   POST refunds   the clock job (service key): sends waiting refunds and checks the ones sent
//
// Settings (only on the server): CASHFREE_CLIENT_ID, CASHFREE_CLIENT_SECRET, CASHFREE_ENV ("sandbox" | "production"), and the usual
// SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_PUBLIC_URL. Sandbox payments are marked as test payments.
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const API_VERSION = "2025-01-01";
const env = (k: string) => Deno.env.get(k) ?? "";
const SANDBOX = env("CASHFREE_ENV") !== "production";
const BASE = SANDBOX ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg";
// where Cashfree may send the driver back to after a card payment
const ORIGINS = ["https://charge-beta.waytaraenergy.com", "https://charge.waytaraenergy.com", "http://localhost:8094", "http://localhost:3092"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const no = (error: string, status = 400) => json({ error }, status);

const admin = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const asUser = (auth: string) => createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });

class CashfreeError extends Error {
  constructor(message: string, readonly status: number, readonly body: unknown) {
    super(message);
  }
}

/** A UUID made from a text: Cashfree's idempotency keys must be UUIDs, and a retry must use the same one. */
async function uuidFrom(text: string): Promise<string> {
  const h = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`waytara:${text}`))), (b) => b.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function cashfree<T>(method: "GET" | "POST", path: string, body?: unknown, idem?: string): Promise<T> {
  if (!env("CASHFREE_CLIENT_ID") || !env("CASHFREE_CLIENT_SECRET")) throw new CashfreeError("Payments are not set up yet.", 503, null);
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "x-client-id": env("CASHFREE_CLIENT_ID"),
      "x-client-secret": env("CASHFREE_CLIENT_SECRET"),
      "x-api-version": API_VERSION,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(idem ? { "x-idempotency-key": await uuidFrom(idem) } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) throw new CashfreeError((data as { message?: string } | null)?.message ?? `Cashfree ${res.status}`, res.status, data);
  return data as T;
}

type CfPayment = { cf_payment_id: string | number; payment_status: string; payment_group?: string; bank_reference?: string | null; payment_method?: Record<string, unknown> };
type CfRefund = { cf_refund_id: string | number; refund_id: string; refund_status: string; refund_arn?: string | null };

/** Cashfree's way of paying, as the database's word. Orders allow only UPI, cards and net banking. */
function methodOf(p: CfPayment): "upi" | "card" | "netbanking" {
  const g = (p.payment_group ?? Object.keys(p.payment_method ?? {})[0] ?? "").toLowerCase();
  if (g.includes("card")) return "card";
  if (g.includes("net")) return "netbanking";
  return "upi";
}

/** Records what Cashfree says about one payment of an order. Safe to call again for the same payment (webhook and check both do). */
async function record(paymentId: string, p: CfPayment, payload: unknown) {
  const db = admin();
  const event = `cf:${p.cf_payment_id}:${p.payment_status}`;
  if (p.payment_status === "SUCCESS") {
    const { error } = await db.rpc("payment_paid", {
      p_payment: paymentId,
      p_gateway_payment_id: String(p.cf_payment_id),
      p_method: methodOf(p),
      p_utr: p.bank_reference ?? null,
      p_event_id: event,
      p_payload: payload,
    });
    if (error) throw error;
  } else if (["FAILED", "USER_DROPPED", "CANCELLED", "VOID"].includes(p.payment_status)) {
    const { error } = await db.rpc("payment_failed", { p_payment: paymentId, p_event_id: event, p_payload: payload });
    if (error) throw error;
  }
}

async function signedIn(req: Request): Promise<{ db: SupabaseClient; id: string } | null> {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const db = asUser(auth);
  const { data } = await db.auth.getUser(auth.slice(7));
  return data.user ? { db, id: data.user.id } : null;
}

async function order(req: Request): Promise<Response> {
  const me = await signedIn(req);
  if (!me) return no("Sign in with your phone number.", 401);
  const b = (await req.json().catch(() => ({}))) as { purpose?: unknown; amount?: unknown; charger?: unknown; back?: unknown };
  const purpose = b.purpose === "topup" ? "topup" : b.purpose === "charge" ? "charge" : null;
  const amount = Number(b.amount);
  if (!purpose || !Number.isFinite(amount) || amount <= 0 || amount > 100000) return no("Choose an amount.");
  const charger = purpose === "charge" && typeof b.charger === "string" ? b.charger : null;

  const { data: id, error } = await me.db.rpc("new_payment", { p_purpose: purpose, p_amount: amount, p_charger: charger });
  if (error) return no(error.code === "P0001" ? error.message : "The payment could not be started. Try again.");
  const { data: profile } = await admin().from("profiles").select("phone, name").eq("id", me.id).maybeSingle();
  const phone = String(profile?.phone ?? "").replace(/\D/g, "").slice(-10);
  if (phone.length !== 10) return no("Your phone number is missing. Sign in again.");

  const origin = ORIGINS.includes(req.headers.get("Origin") ?? "") ? req.headers.get("Origin")! : ORIGINS[0];
  // the app's pages that take ?order= back from the bank's page
  const back = purpose === "charge" ? `/c/${charger}` : b.back === "/limits" ? "/limits" : "/money";
  try {
    const o = await cashfree<{ order_id: string; payment_session_id: string }>(
      "POST",
      "/orders",
      {
        order_id: id,
        order_amount: Math.round(amount * 100) / 100,
        order_currency: "INR",
        customer_details: { customer_id: me.id, customer_phone: phone, ...(profile?.name ? { customer_name: String(profile.name).slice(0, 100) } : {}) },
        order_meta: { return_url: `${origin}${back}?order={order_id}`, notify_url: `${env("SUPABASE_PUBLIC_URL")}/functions/v1/payments/webhook`, payment_methods: "upi,cc,dc,nb" },
        order_note: (purpose === "charge" ? "EV charging" : "WayTara wallet").slice(0, 200),
        order_expiry_time: new Date(Date.now() + 20 * 60_000).toISOString(),
      },
      `order:${id}`,
    );
    await admin().rpc("payment_ordered", { p_payment: id, p_order_id: o.order_id, p_test: SANDBOX });
    return json({ order_id: id, payment_session_id: o.payment_session_id, mode: SANDBOX ? "sandbox" : "production" });
  } catch (e) {
    console.warn("[payments/order]", e instanceof CashfreeError ? { status: e.status, body: e.body } : e);
    await admin().from("payments").update({ status: "cancelled" }).eq("id", id).eq("status", "created");
    // 401/403: the keys are wrong or not for this mode; 503: none set. (Not 502: Cloudflare puts its own page over that.)
    const notSetUp = e instanceof CashfreeError && [401, 403, 503].includes(e.status);
    return no(notSetUp ? "Payments are not set up yet. Nothing was taken." : "Cashfree did not answer. Nothing was taken. Try again.", notSetUp ? 503 : 424);
  }
}

async function upi(req: Request): Promise<Response> {
  if (!(await signedIn(req))) return no("Sign in with your phone number.", 401);
  const b = (await req.json().catch(() => ({}))) as { payment_session_id?: unknown; qr?: unknown };
  if (typeof b.payment_session_id !== "string" || b.payment_session_id.length < 10 || b.payment_session_id.length > 400) return no("No payment to open.");
  const channel = b.qr === true ? "qrcode" : "link";
  try {
    const r = await cashfree<{ data?: { payload?: Record<string, string> | null } }>("POST", "/orders/sessions", {
      payment_session_id: b.payment_session_id,
      payment_method: { upi: { channel } },
    });
    const p = r.data?.payload ?? {};
    if (channel === "qrcode") return json(p.qrcode ? { qr: p.qrcode } : { fallback: true });
    const pick = (k: string) => (typeof p[k] === "string" && p[k] ? p[k] : null);
    const apps = { gpay: pick("gpay"), phonepe: pick("phonepe"), paytm: pick("paytm"), bhim: pick("bhim"), any: pick("default") };
    return json(apps.any || apps.gpay || apps.phonepe || apps.paytm ? { apps } : { fallback: true });
  } catch (e) {
    // no UPI links for this account yet ("S2S payments" off): the app opens Cashfree's own page instead
    console.warn("[payments/upi]", e instanceof CashfreeError ? { status: e.status, body: e.body } : e);
    return json({ fallback: true });
  }
}

async function status(req: Request, url: URL): Promise<Response> {
  const me = await signedIn(req);
  if (!me) return no("Sign in with your phone number.", 401);
  const id = url.searchParams.get("order") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return no("No such payment.", 404);
  const { data: p } = await me.db.from("payments").select("id, status, gateway_order_id, created_at").eq("id", id).maybeSingle();
  if (!p) return no("No such payment.", 404);
  if (p.status === "paid") return json({ status: "paid" });
  if (p.status === "failed" || p.status === "cancelled") return json({ status: "failed" });
  if (!p.gateway_order_id) return json({ status: "failed" });
  // not heard from Cashfree yet: ask it
  try {
    const list = await cashfree<CfPayment[]>("GET", `/orders/${encodeURIComponent(p.gateway_order_id)}/payments`);
    const won = list.find((x) => x.payment_status === "SUCCESS");
    if (won) {
      await record(p.id, won, { checked: true, payment: won });
      return json({ status: "paid" });
    }
  } catch (e) {
    console.warn("[payments/status]", e instanceof CashfreeError ? { status: e.status, body: e.body } : e);
  }
  return json({ status: Date.now() - Date.parse(p.created_at) > 25 * 60_000 ? "expired" : "pending" });
}

/** Cashfree's webhook signature: base64(HMAC-SHA256(secret, timestamp + raw body)), compared in constant time. */
async function signatureOk(raw: string, ts: string | null, sig: string | null): Promise<boolean> {
  if (!ts || !sig || !env("CASHFREE_CLIENT_SECRET")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env("CASHFREE_CLIENT_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ts + raw)));
  const want = btoa(String.fromCharCode(...mac));
  if (want.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

async function webhook(req: Request): Promise<Response> {
  const raw = await req.text();
  if (!(await signatureOk(raw, req.headers.get("x-webhook-timestamp"), req.headers.get("x-webhook-signature")))) return no("Bad signature.", 401);
  const m = JSON.parse(raw) as { type?: string; data?: { order?: { order_id?: string }; payment?: CfPayment; refund?: CfRefund & { refund_status?: string } } };
  try {
    if (m.data?.refund?.refund_id) {
      const r = m.data.refund;
      if (r.refund_status === "SUCCESS" || r.refund_status === "CANCELLED") {
        await admin().rpc("refund_done", { p_refund: r.refund_id, p_gateway_refund_id: String(r.cf_refund_id), p_arn: r.refund_arn ?? null, p_ok: r.refund_status === "SUCCESS" });
      }
    } else if (m.data?.order?.order_id && m.data.payment) {
      await record(m.data.order.order_id, m.data.payment, m);
    }
  } catch (e) {
    console.error("[payments/webhook]", m.type, e);
    return no("Not recorded.", 500); // Cashfree sends it again
  }
  return json({ ok: true });
}

/** Sends the refunds the database has waiting, and asks after the ones Cashfree has not finished. Only the clock job calls this. */
async function refunds(req: Request): Promise<Response> {
  if (req.headers.get("Authorization") !== `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`) return no("Not for you.", 401);
  const db = admin();
  const { data: list, error } = await db.rpc("refunds_to_send", { p_limit: 20 });
  if (error) return no(error.message, 500);
  const out: Record<string, string> = {};
  for (const r of (list ?? []) as { id: string; amount: number; reason: string | null; order_id: string }[]) {
    try {
      let cf: CfRefund;
      try {
        cf = await cashfree<CfRefund>("GET", `/orders/${encodeURIComponent(r.order_id)}/refunds/${encodeURIComponent(r.id)}`);
      } catch (e) {
        if (!(e instanceof CashfreeError) || e.status !== 404) throw e;
        cf = await cashfree<CfRefund>(
          "POST",
          `/orders/${encodeURIComponent(r.order_id)}/refunds`,
          { refund_amount: Number(r.amount), refund_id: r.id, refund_note: (r.reason ?? "WayTara refund").slice(0, 100), refund_speed: "STANDARD" },
          `refund:${r.id}`,
        );
      }
      await db.rpc("refund_sent", { p_refund: r.id, p_gateway_refund_id: String(cf.cf_refund_id) });
      if (cf.refund_status === "SUCCESS" || cf.refund_status === "CANCELLED") {
        await db.rpc("refund_done", { p_refund: r.id, p_gateway_refund_id: String(cf.cf_refund_id), p_arn: cf.refund_arn ?? null, p_ok: cf.refund_status === "SUCCESS" });
      }
      out[r.id] = cf.refund_status;
    } catch (e) {
      console.warn("[payments/refunds]", r.id, e instanceof CashfreeError ? { status: e.status, body: e.body } : e);
      out[r.id] = "error";
    }
  }
  return json({ refunds: out });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  const what = url.pathname.replace(/^.*\/payments\/?/, "").replace(/\/$/, "");
  try {
    if (req.method === "POST" && what === "order") return await order(req);
    if (req.method === "POST" && what === "upi") return await upi(req);
    if (req.method === "GET" && what === "status") return await status(req, url);
    if (req.method === "POST" && what === "webhook") return await webhook(req);
    if (req.method === "POST" && what === "refunds") return await refunds(req);
    return no("Not found.", 404);
  } catch (e) {
    console.error("[payments]", what, e);
    return no("Something went wrong. Try again.", 500);
  }
});
