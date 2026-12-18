import "server-only";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@waytara/supabase/service-role";
import type { PublicReview, Rating } from "@waytara/charge/feedback";
import { readCode, type ChargerInfo, type Weekend } from "@waytara/charge/place";
import { chargersNow } from "@/lib/hub";
import type { ChargerAvailability, OwnerStatus } from "@/lib/ev";
import { registrations, type Registered } from "./registered";
import { haversine } from "./route";
import { sampleChargeView, sampleFind, sampleReviews, sampleRpc, sampleScenario, sampleToken, tokenScenario } from "./sample";

// The driver's side on the server (charge.waytaraenergy.com): their sign-in cookie (90 days, made after the phone OTP), the database's charge_*
// functions (service role: a driver has no WayTara account) and what a charger page shows.

const COOKIE = "wt_driver";
const TOKEN_RE = /^[A-Za-z0-9_-]{20,128}$/;
const base = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };

/** The service-role client. Sample data: a call made with a sample token is answered by lib/charge/sample.ts and never reaches the database. */
export const driverDb = () => {
  const db = createServiceRoleClient();
  return new Proxy(db, {
    get(target, prop) {
      const v = Reflect.get(target, prop, target) as unknown;
      if (prop === "rpc") {
        const rpc = (v as (...a: unknown[]) => unknown).bind(target);
        return (fn: string, args?: Record<string, unknown>, opts?: unknown) => (tokenScenario(args?.p_token) ? sampleRpc(fn, args ?? {}) : rpc(fn, args, opts));
      }
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  });
};

/** The signed-in driver's token. Sample data on: a sample token instead (none for "Visitor"). */
export async function driverToken(): Promise<string | null> {
  const sample = await sampleScenario();
  if (sample) return sample === "visitor" ? null : sampleToken(sample);
  return realDriverToken();
}

/** The real sign-in, whatever the sample data says (to check who may switch it on). */
export async function realDriverToken(): Promise<string | null> {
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

/** A driver's rupee wallet. available = balance - held (+ the pay-as-you-go room once a UPI AutoPay mandate is active). */
export interface Wallet {
  balance: number;
  /** held for charges running or about to start */
  held: number;
  postpaid_on: boolean;
  postpaid_limit: number;
  mandate: "pending" | "active" | "paused" | "cancelled" | "failed" | null;
  postpaid_room: number;
  available: number;
  /** real money (false: test money until wallets are switched on) */
  live: boolean | null;
}

/** What a family member may still charge on the owner's account (left: null = no limit). */
export interface FamilyUse {
  left: number | null;
  extra_left: number;
  in_hours: boolean;
  used_today: number;
  used_week: number;
  used_month: number;
  used_total: number;
  extra_used: number;
  /** extra ₹ the owner added that is left (used from the owner's wallet once the limits and extra kWh are used) */
  extra_rupees_left?: number;
  extra_rupees_used?: number;
  today_allowance: number | null;
}

export interface FamilyMember {
  id: string;
  phone: string;
  name: string | null;
  daily_kwh: number | null;
  weekly_kwh: number | null;
  monthly_kwh: number | null;
  total_kwh: number | null;
  hours_from: string | null;
  hours_to: string | null;
  carry_forward: boolean;
  extra_kwh: number;
  extra_rupees?: number;
  added_at: string;
  signed_up: boolean;
  use: FamilyUse;
  /** rupees spent from the owner's wallet this month */
  spent_month: number;
  /** kWh per day, last 14 days */
  days: { day: string; kwh: number }[];
}

/** What a site says about itself (charge_site_info): facilities, hours, the seller's GST, and its chargers' cashback. */
export interface SitePlace {
  facilities: string[];
  note: string | null;
  /** HH:MM; both null = open all day */
  open_from: string | null;
  open_to: string | null;
  /** Saturday and Sunday */
  weekend?: Weekend;
  weekend_from?: string | null;
  weekend_to?: string | null;
  open_now: boolean;
  /** pictures of the station in the bucket charge-photos, the best one first */
  photos?: string[];
  seller_name: string | null;
  /** the price includes this much GST (null: none) */
  gst_pct: number | null;
  /** by charger */
  cashback: Record<string, { pct: number; max: number | null }> | null;
}

/** The places of some sites, by site id. Extra information only: empty when it cannot be read. */
export async function sitePlaces(sites: string[]): Promise<Record<string, SitePlace>> {
  if (sites.length === 0) return {};
  const { data, error } = await driverDb().rpc("charge_site_cards", { p_sites: [...new Set(sites)] });
  return error || !data ? {} : (data as unknown as Record<string, SitePlace>);
}

/** The number, plug, connectors and mount of some chargers, by charger id. Extra information only: empty when it cannot be read. */
export async function chargerInfos(ids: string[]): Promise<Record<string, ChargerInfo>> {
  if (ids.length === 0) return {};
  const { data, error } = await driverDb().rpc("charge_charger_cards", { p_ids: ids });
  return error || !data ? {} : (data as unknown as Record<string, ChargerInfo>);
}

export interface ChargeView {
  driver: { id: string; phone: string; name: string | null; after_limit: "stop" | "wallet" };
  charger: {
    id: string;
    label: string | null;
    site_id: string;
    site_name: string;
    latitude: number | null;
    longitude: number | null;
    public: boolean;
    price_per_kwh: number | null;
    free_kwh_day: number | null;
    discount_pct: number | null;
    offer: string | null;
  };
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
  open: {
    session_id: string;
    started_at: string;
    target_kwh: number | null;
    kwh: number | null;
    source: string;
    payment_id: string | null;
    /** a charge from a wallet: its price and the money held for it */
    price_per_kwh: number | null;
    amount_held: number | null;
  } | null;
  unused_payment: { id: string; kwh_bought: number; amount: number; paid_at: string } | null;
  /** the driver's wallet (null = a wallet cannot be used at this charger) */
  wallet: Wallet | null;
  /** the driver is in someone's family: the owner's allowance at this charger and the owner's wallet, within the member's own limits */
  family: {
    owner_phone: string;
    owner_name: string | null;
    use: FamilyUse;
    limits: { daily_kwh: number | null; weekly_kwh: number | null; monthly_kwh: number | null; total_kwh: number | null; hours_from: string | null; hours_to: string | null };
    access: { status: "active" | "stopped"; daily_kwh: number | null; monthly_kwh: number | null; use: ChargeUse | null } | null;
    wallet: Wallet | null;
    price_per_kwh: number | null;
  } | null;
  /** facilities, hours, GST and cashback of the site */
  place?: SitePlace | null;
  availability: ChargerAvailability;
  /** what its owner says: out of service, a short update */
  status?: OwnerStatus | null;
  kw: number | null;
  /** kWh so far of the driver's running charge */
  kwh_now: number | null;
}

/** What the charger page shows the signed-in driver. */
export async function chargeView(token: string, equipment: string): Promise<{ ok: true; view: ChargeView } | { ok: false; message: string; signedOut: boolean; status: number }> {
  if (tokenScenario(token)) return sampleChargeView(token, equipment);
  const { data, error } = await driverDb().rpc("charge_view", { p_token: token, p_equipment: equipment });
  if (error || !data) {
    const m = dbMessage(error, "This charger could not be read right now.");
    return { ok: false, ...m, status: m.signedOut ? 401 : error?.code === "P0002" ? 404 : 502 };
  }
  const v = data as unknown as Omit<ChargeView, "availability" | "status" | "kw" | "kwh_now">;
  const [now, places] = await Promise.all([chargersNow([equipment], v.open ? equipment : null, token), sitePlaces([v.charger.site_id])]);
  const a = now.get(equipment) ?? { availability: "offline" as const, kw: null, status: null };
  return { ok: true, view: { ...v, place: places[v.charger.site_id] ?? null, availability: a.availability, status: a.status, kw: a.kw, kwh_now: v.open?.kwh ?? null } };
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
    source: "access" | "free" | "paid" | "family" | "wallet";
    payment_id: string | null;
    /** what the charge cost (a paid charge, or one from a wallet once settled) */
    amount_used: number | null;
    billing: "free" | "statement" | null;
    statement_price: number | null;
    /** a charge from a wallet: its price, what was held, and when it was settled */
    wallet_price: number | null;
    amount_held: number | null;
    kwh_held: number | null;
    settled_at: string | null;
    /** a family charge, or one from someone else's wallet: whose account it was on */
    on_account_of: string | null;
    /** the GST inside what it cost, the seller, and cashback from the site */
    gst_pct?: number | null;
    gst_amount?: number | null;
    gstin?: string | null;
    seller_name?: string | null;
    cashback_amount?: number | null;
  }[];
  payments: {
    id: string;
    order_id: string;
    /** charge: paid before one charge; topup: money into a wallet */
    kind: "charge" | "topup";
    site: string | null;
    charger: string | null;
    created_at: string;
    status: string;
    is_test: boolean;
    price_per_kwh: number | null;
    kwh_bought: number | null;
    amount: number;
    payment_method: string | null;
    method_detail: Record<string, unknown> | null;
    bank_reference: string | null;
    cf_payment_id: string | null;
    paid_at: string | null;
    kwh_delivered: number | null;
    amount_used: number | null;
    /** what was not used, and the cashback */
    refund_amount: number | null;
    cashback_amount?: number | null;
    refund_status: string | null;
    refund_arn: string | null;
    refund_id: string | null;
    refund_at: string | null;
    refund_done_at: string | null;
    /** a top-up into someone else's wallet (the family owner) */
    for_phone: string | null;
  }[];
}

/** The signed-in driver's charges and payments, or null when the token no longer signs anyone in. */
export async function driverHistory(token: string): Promise<ChargeHistory | null> {
  const { data, error } = await driverDb().rpc("charge_history", { p_token: token });
  return error || !data ? null : (data as unknown as ChargeHistory);
}

export interface ChargeAccount {
  driver: { id: string; phone: string; name: string | null; after_limit: "stop" | "wallet"; since: string };
  wallet: Wallet;
  /** the family the driver is in, with the owner's wallet */
  family: (FamilyMember & { owner_phone: string; owner_wallet: Wallet }) | null;
  /** how many people the driver added */
  members: number;
  /** registered allowances at sites */
  access: {
    site_id: string;
    site_name: string;
    name: string | null;
    status: "active" | "stopped";
    daily_kwh: number | null;
    monthly_kwh: number | null;
    billing: "free" | "statement";
    price_per_kwh: number | null;
    after_limit: "stop" | "pay";
    use: ChargeUse | null;
  }[];
  totals: { charges: number; kwh: number; month_charges: number; month_kwh: number };
  spent: { total: number; month: number };
}

/** The Wallet, Limits and Profile screens: the driver's profile, wallet, family and registered allowances. */
export async function driverAccount(token: string): Promise<ChargeAccount | null> {
  const { data, error } = await driverDb().rpc("charge_account", { p_token: token });
  return error || !data ? null : (data as unknown as ChargeAccount);
}

export interface WalletEntry {
  id: string;
  kind: "topup" | "charge" | "withdraw" | "adjust" | "cashback";
  amount: number;
  is_test: boolean;
  note: string | null;
  created_at: string;
  /** a family member who topped up or charged */
  by_phone: string | null;
  order_id: string | null;
  payment_method: string | null;
  method_detail: Record<string, unknown> | null;
  cf_payment_id: string | null;
  bank_reference: string | null;
  kwh_charged: number | null;
  price_per_kwh: number | null;
  session_id: string | null;
  site: string | null;
  charger: string | null;
  withdraw_status: "pending" | "done" | "failed" | null;
}

export interface WalletHistory {
  wallet: Wallet;
  entries: WalletEntry[];
  holds: { pass_id: string; amount_held: number; kwh_held: number; charger: string | null; created_at: string }[];
}

export async function driverWallet(token: string): Promise<WalletHistory | null> {
  const { data, error } = await driverDb().rpc("charge_wallet_history", { p_token: token, p_limit: 100 });
  return error || !data ? null : (data as unknown as WalletHistory);
}

export interface FamilyList {
  phone: string;
  max: number;
  members: FamilyMember[];
  member_of: (FamilyMember & { owner_phone: string; owner_name: string | null }) | null;
}

export async function driverFamily(token: string): Promise<FamilyList | null> {
  const { data, error } = await driverDb().rpc("charge_family_list", { p_token: token });
  return error || !data ? null : (data as unknown as FamilyList);
}

export interface FoundCharger {
  id: string;
  label: string;
  site_id: string;
  site_name: string;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  rated_kw: number | null;
  price_per_kwh: number | null;
  discount_pct: number | null;
  offer: string | null;
  free_kwh_day: number | null;
  /** the price after the discount */
  price_now: number | null;
  busy: boolean;
  distance_km: number | null;
  /** the charger's state now (added by /api/c/find for the nearest ones): free, a car plugged in, in use, yours, out of service */
  availability?: ChargerAvailability;
  /** what its owner says: out of service, a short update (added with the state) */
  status?: OwnerStatus | null;
  /** the site's power set-up (sites.power_package, added by /api/c/find), e.g. solar_battery_inverter_ev or ev_charger_only */
  power?: string | null;
  /** drivers' ratings of the site; none yet: null */
  rating?: { avg: number; count: number } | null;
  /** in use: about how many minutes until the charge running there is done (its kWh asked for at the power now); unknown: null */
  free_in_min?: number | null;
  place?: SitePlace | null;
  /** its number, plug, connectors and mount */
  info?: ChargerInfo | null;
  /** only for registered numbers: listed because this driver (or their family owner) is one */
  private?: boolean;
  /** its owner lets drivers book a time (added by /api/c/find) */
  bookable?: boolean;
  /** what the driver's registration at this charger gives them */
  registered?: Registered | null;
}

/** A charger as charge_site_board gives it (the part used here). */
interface BoardRow {
  id: string;
  label: string;
  rated_kw: number | string | null;
  public: boolean;
  price_per_kwh: number | string | null;
  discount_pct: number | string | null;
  offer: string | null;
  free_kwh_day: number | string | null;
  running: unknown;
  mine: { price_per_kwh: number | string | null } | null;
}

/** The chargers this driver is registered for, private ones included (nobody else gets to see those). */
async function registeredChargers(token: string, lat: number | null, lng: number | null): Promise<FoundCharger[]> {
  const db = driverDb();
  const fam = await driverFamily(token);
  if (!fam) return []; // signed out since
  const phones = [fam.phone, ...(fam.member_of ? [fam.member_of.owner_phone] : [])];
  const { data: rows, error } = await db
    .from("charge_access")
    .select("site_id, phone, charger_ids, billing, daily_kwh, monthly_kwh, after_limit, pass_id")
    .in("phone", phones)
    .eq("status", "active");
  if (error) throw new Error(error.message);
  if (!rows?.length) return [];
  // a registration with an end date that has passed no longer counts
  const { data: passes } = await db
    .from("ev_guest_passes")
    .select("id")
    .in("id", rows.flatMap((r) => (r.pass_id ? [r.pass_id] : [])))
    .lte("valid_to", new Date().toISOString());
  const over = new Set((passes ?? []).map((p) => p.id));
  const mine = registrations(rows.filter((r) => !r.pass_id || !over.has(r.pass_id)), fam.phone);
  const siteIds = [...new Set([...mine.values()].map((r) => r.site_id))];
  if (siteIds.length === 0) return [];
  const [{ data: sites }, ...boards] = await Promise.all([
    db.from("sites").select("id, name, latitude, longitude, address").in("id", siteIds).is("customer_hidden_at", null),
    ...siteIds.map((s) => db.rpc("charge_site_board", { p_site: s, p_token: token })),
  ]);
  const siteOf = new Map((sites ?? []).map((s) => [s.id, s]));
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return boards.flatMap((b) => {
    const board = b.data as unknown as { site_id: string; chargers: BoardRow[] } | null;
    const s = board ? siteOf.get(board.site_id) : null;
    if (!board || !s) return [];
    const at = s.latitude !== null && s.longitude !== null ? { lat: Number(s.latitude), lng: Number(s.longitude) } : null;
    const a = (s.address ?? {}) as { line1?: string | null; city?: string | null };
    return board.chargers.flatMap((c): FoundCharger[] => {
      const r = mine.get(c.id);
      if (!r) return [];
      const { site_id, ...registered } = r;
      return [
        {
          id: c.id,
          label: c.label,
          site_id,
          site_name: s.name,
          latitude: at?.lat ?? null,
          longitude: at?.lng ?? null,
          address: [a.line1, a.city].filter(Boolean).join(", ") || null,
          rated_kw: num(c.rated_kw),
          price_per_kwh: num(c.price_per_kwh),
          discount_pct: num(c.discount_pct),
          offer: c.offer,
          free_kwh_day: num(c.free_kwh_day),
          price_now: num(c.mine?.price_per_kwh),
          busy: !!c.running,
          distance_km: at && lat !== null && lng !== null ? Math.round(haversine({ lat, lng }, at) / 10) / 100 : null,
          private: !c.public,
          registered,
        },
      ];
    });
  });
}

/** Public chargers nearest a point first (no point: by site name), matching a search (signed out too), and the ones a signed-in driver is registered for. */
export async function findChargers(lat: number | null, lng: number | null, q: string | null, limit = 50): Promise<FoundCharger[] | null> {
  if (await sampleScenario()) return sampleFind(lat, lng, q, limit);
  const token = await driverToken();
  // the number under a QR code names one charger
  const code = readCode(q ?? "");
  const { data: coded } = code ? await driverDb().rpc("charge_charger_by_code", { p_code: code }) : { data: null };
  if (coded) q = null;
  const [{ data, error }, own] = await Promise.all([
    driverDb().rpc("charge_find_chargers", { p_lat: lat, p_lng: lng, p_q: q, p_limit: coded ? 500 : limit }),
    token
      ? registeredChargers(token, lat, lng).catch((e: unknown) => {
          console.error("[charge] a driver's own chargers could not be read:", e instanceof Error ? e.message : e);
          return [];
        })
      : [],
  ]);
  if (error) return null;
  const words = (q ?? "").trim().toLowerCase();
  const ownIds = new Set(own.map((c) => c.id));
  const list = [
    ...own.filter((c) => !words || `${c.site_name} ${c.label} ${c.address ?? ""}`.toLowerCase().includes(words)),
    ...((data ?? []) as unknown as FoundCharger[]).filter((c) => !ownIds.has(c.id)),
  ].sort((a, b) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9) || a.site_name.localeCompare(b.site_name) || a.label.localeCompare(b.label));
  const shown = coded ? list.filter((c) => c.id === coded) : list;
  const [places, infos, ratings] = await Promise.all([sitePlaces(shown.map((c) => c.site_id)), chargerInfos(shown.map((c) => c.id)), siteRatings(shown.map((c) => c.site_id))]);
  return shown.map((c) => ({ ...c, rating: ratings[c.site_id] ?? null, place: places[c.site_id] ?? null, info: infos[c.id] ?? null }));
}

/** Each site's rating; none: left out. */
async function siteRatings(sites: string[]): Promise<Record<string, Rating>> {
  if (!sites.length) return {};
  const { data } = await driverDb().rpc("charge_site_ratings", { p_sites: [...new Set(sites)] });
  return (data ?? {}) as unknown as Record<string, Rating>;
}

/** The newest reviews of a site that have words. */
export async function siteReviews(site: string): Promise<PublicReview[]> {
  if (await sampleScenario()) return sampleReviews(site);
  const { data } = await driverDb().rpc("charge_site_reviews", { p_site: site, p_limit: 20 });
  return (data ?? []) as unknown as PublicReview[];
}

/** The driver's settings, their own limits (a budget on charges from their wallet) with what is used, pay as you go and the wallet. */
export interface Profile {
  driver: { id: string; phone: string; name: string | null; email: string | null; since: string; after_limit: "stop" | "wallet"; postpaid_on: boolean; postpaid_limit: number };
  limits: { daily_kwh: number | null; weekly_kwh: number | null; monthly_kwh: number | null; total_kwh: number | null; total_from: string; use_overall: boolean };
  used: { today: number; week: number; month: number; total: number };
  resets: { day: string; week: string; month: string };
  mandate: { status: "pending" | "active" | "paused" | "cancelled" | "failed"; max_amount: number; created_at: string; subscription_id: string | null } | null;
  collections: { payment_id: string; amount: number; status: string; created_at: string }[];
  wallet: Wallet;
}

export async function driverProfile(token: string): Promise<Profile | null> {
  return (await readProfile(token)).profile;
}

/** The profile, or why it could not be read (signedOut only when the sign-in itself is no longer valid). */
export async function readProfile(token: string): Promise<{ profile: Profile | null; message: string; signedOut: boolean }> {
  const { data, error } = await driverDb().rpc("charge_profile", { p_token: token });
  if (!error && data) return { profile: data as unknown as Profile, message: "", signedOut: false };
  if (error) console.error("charge_profile", error.code, error.message);
  return { profile: null, ...dbMessage(error, "Your profile could not be read right now.") };
}
