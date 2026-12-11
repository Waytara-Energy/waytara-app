import "server-only";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@waytara/supabase/service-role";
import { chargersNow } from "@/lib/hub";
import type { ChargerAvailability } from "@/lib/ev";

// The driver's side on the server (charge.waytaraenergy.com): their sign-in cookie (90 days, made after the phone OTP), the database's charge_*
// functions (service role: a driver has no WayTara account) and what a charger page shows.

const COOKIE = "wt_driver";
const TOKEN_RE = /^[A-Za-z0-9_-]{20,128}$/;
const base = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };

export const driverDb = () => createServiceRoleClient();

export async function driverToken(): Promise<string | null> {
  const t = (await cookies()).get(COOKIE)?.value ?? null;
  return t && TOKEN_RE.test(t) ? t : null;
}

export async function keepDriver(token: string) {
  (await cookies()).set(COOKIE, token, { ...base, maxAge: 90 * 24 * 3600 });
}

export async function forgetDriver() {
  (await cookies()).delete(COOKIE);
}

/** A database error as a short message for the driver (the functions raise plain sentences), and whether it means "sign in again". */
export function dbMessage(e: { message?: string; code?: string } | null, fallback: string): { message: string; signedOut: boolean } {
  if (!e) return { message: fallback, signedOut: false };
  if (e.code === "28000") return { message: "Sign in again with your phone number.", signedOut: true };
  const m = e.message ?? "";
  return { message: /^[A-Z][^\n]{3,160}[.!?]$/.test(m) ? m : fallback, signedOut: false };
}

export interface ChargeUse {
  state?: string;
  used_today: number;
  used_month: number;
  left_today: number | null;
  left_month: number | null;
  left_stay?: number | null;
}

export interface ChargeView {
  driver: { id: string; phone: string };
  charger: { id: string; label: string | null; site_id: string; site_name: string; public: boolean; price_per_kwh: number | null; free_kwh_day: number | null };
  payments_on: boolean;
  /** the site is in test mode: choosing kWh / an amount starts without paying */
  test_mode: boolean;
  access: {
    id: string;
    status: "active" | "stopped";
    name: string | null;
    label: string | null;
    daily_kwh: number | null;
    monthly_kwh: number | null;
    billing: "free" | "statement";
    price_per_kwh: number | null;
    after_limit: "stop" | "pay";
    use: ChargeUse | null;
    /** when a copied guest pass still ends (null = no end) */
    ends_at: string | null;
  } | null;
  free: { kwh_day: number; left_today: number } | null;
  price_per_kwh: number | null;
  open: { session_id: string; started_at: string; target_kwh: number | null; kwh: number | null; source: string; payment_id: string | null } | null;
  unused_payment: { id: string; kwh_bought: number; amount: number; paid_at: string } | null;
  availability: ChargerAvailability;
  kw: number | null;
  /** kWh so far of the driver's running charge */
  kwh_now: number | null;
}

/** What the charger page shows the signed-in driver. */
export async function chargeView(token: string, equipment: string): Promise<{ ok: true; view: ChargeView } | { ok: false; message: string; signedOut: boolean; status: number }> {
  const { data, error } = await driverDb().rpc("charge_view", { p_token: token, p_equipment: equipment });
  if (error || !data) {
    const m = dbMessage(error, "This charger could not be read right now.");
    return { ok: false, ...m, status: m.signedOut ? 401 : error?.code === "P0002" ? 404 : 502 };
  }
  const v = data as unknown as Omit<ChargeView, "availability" | "kw" | "kwh_now">;
  const now = await chargersNow([equipment], v.open ? equipment : null);
  const a = now.get(equipment) ?? { availability: "offline" as const, kw: null };
  return { ok: true, view: { ...v, availability: a.availability, kw: a.kw, kwh_now: v.open?.kwh ?? null } };
}

export interface ChargeHistory {
  phone: string;
  charges: {
    id: string;
    equipment_id: string;
    charger: string | null;
    site: string;
    started_at: string;
    ended_at: string | null;
    status: string;
    stop_reason: string | null;
    kwh: number | null;
    source: "access" | "free" | "paid";
    payment_id: string | null;
    amount_used: number | null;
    billing: "free" | "statement" | null;
    statement_price: number | null;
  }[];
  payments: {
    id: string;
    order_id: string;
    site: string;
    charger: string | null;
    created_at: string;
    status: string;
    is_test: boolean;
    price_per_kwh: number;
    kwh_bought: number;
    amount: number;
    payment_method: string | null;
    method_detail: Record<string, unknown> | null;
    bank_reference: string | null;
    cf_payment_id: string | null;
    paid_at: string | null;
    kwh_delivered: number | null;
    amount_used: number | null;
    refund_amount: number | null;
    refund_status: string | null;
    refund_arn: string | null;
    refund_id: string | null;
    refund_at: string | null;
    refund_done_at: string | null;
  }[];
}

/** The signed-in driver's charges and payments, or null when the token no longer signs anyone in. */
export async function driverHistory(token: string): Promise<ChargeHistory | null> {
  const { data, error } = await driverDb().rpc("charge_history", { p_token: token });
  return error || !data ? null : (data as unknown as ChargeHistory);
}
