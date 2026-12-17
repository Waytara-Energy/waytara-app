import "server-only";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { cookies } from "next/headers";
import type { PublicReview, Rating } from "@waytara/charge/feedback";
import { readCode, type ChargerInfo } from "@waytara/charge/place";
import { DOWN_TEXT } from "@waytara/charge/status";
import type { ChargerAvailability, OwnerStatus } from "@/lib/ev";
import type { BoardCharger, SiteBoard } from "./board-types";
import type { ChargeAccount, ChargeHistory, ChargeUse, ChargeView, FamilyList, FamilyMember, FamilyUse, FoundCharger, Profile, SitePlace, Wallet, WalletHistory } from "./driver";
import type { Registered } from "./registered";
import { openBookings, savedCall, shrink, type Place, type Saved, type SavedCar } from "./sample-saved";
import { isScenario, SAMPLE_COOKIE, type Scenario } from "./sample-scenarios";
import { MORE_SITES } from "./sample-sites";

// The server side of the sample data (see sample-scenarios.ts). While it is on, the driver's sign-in is swapped for a sample token; every
// database call made with that token is answered here instead (lib/charge/driver.ts), so the database never sees it. A charge can be "started"
// and "stopped" for real-looking screens: it runs six times faster than a real one and lives in a cookie, as does a test payment. What the driver saves (cars, bookings, reports, their profile) is kept the same way: sample-saved.ts.

const STATE_COOKIE = "wt_sample_state";
const SAVED_COOKIE = "wt_sample_saved";
const SPEED = 6;
const DAY = 86_400_000;

// ---- the cookie ------------------------------------------------------------------------------------------------------------------------

export async function sampleScenario(): Promise<Scenario | null> {
  const v = (await cookies()).get(SAMPLE_COOKIE)?.value;
  return isScenario(v) ? v : null;
}

export const sampleToken = (s: Scenario) => `sample_${s}_00000000000000000000`;

export function tokenScenario(token: unknown): Scenario | null {
  if (typeof token !== "string" || !token.startsWith("sample_")) return null;
  const s = token.slice(7).split("_")[0];
  return isScenario(s) ? s : null;
}

export async function setSample(s: Scenario | null) {
  const jar = await cookies();
  jar.delete(STATE_COOKIE);
  jar.delete(SAVED_COOKIE);
  if (s) jar.set(SAMPLE_COOKIE, s, { httpOnly: false, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 24 * 3600 });
  else jar.delete(SAMPLE_COOKIE);
}

interface Run {
  /** charger */
  e: string;
  /** started (ms) */
  t: number;
  /** target kWh */
  k: number;
  /** source */
  s: "access" | "free" | "paid" | "wallet" | "family";
  /** stopped from the app (ms) */
  x?: number;
  /** price per kWh (wallet or paid) */
  p?: number | null;
}
interface State {
  run?: Run;
  paid?: { e: string; kwh: number; amount: number; at: number };
  /** the charger somebody is looking at, and since when: the car is "plugged in" there a few seconds later */
  look?: { e: string; t: number };
}
const PLUG_AFTER = 6000;
const LOOKING = 15 * 60_000;

async function readState(): Promise<State> {
  const raw = (await cookies()).get(STATE_COOKIE)?.value;
  if (!raw) return {};
  try {
    return JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as State;
  } catch {
    return {};
  }
}

async function writeState(s: State) {
  (await cookies()).set(STATE_COOKIE, Buffer.from(JSON.stringify(s)).toString("base64url"), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 24 * 3600 });
}

async function readSaved(): Promise<Saved> {
  const raw = (await cookies()).get(SAVED_COOKIE)?.value;
  if (!raw) return {};
  try {
    return JSON.parse(inflateRawSync(Buffer.from(raw, "base64url"), { maxOutputLength: 100_000 }).toString("utf8")) as Saved;
  } catch {
    return {};
  }
}

async function writeSaved(s: Saved) {
  (await cookies()).set(SAVED_COOKIE, deflateRawSync(JSON.stringify(shrink(s))).toString("base64url"), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 24 * 3600 });
}

// ---- the made-up world: four sites around the WayTara office (Chennai), and more all over the city -----------------------------------------------------------------

const id = (n: number) => `5a3e0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const CENTRE = { lat: 13.0418, lng: 80.2605 };
const iso = (ms: number) => new Date(ms).toISOString();
const ago = (minutes: number) => iso(Date.now() - minutes * 60_000);
const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

interface Site {
  id: string;
  name: string;
  payments: boolean;
  power: string;
  rating: Rating | null;
}
const SITES: Record<string, Site> = {
  home: { id: id(1), name: "Green Park Residency", payments: true, power: "solar_battery_inverter_ev", rating: null },
  hub: { id: id(2), name: "WayTara Hub, OMR", payments: true, power: "solar_inverter_ev", rating: { avg: 4.6, count: 38, stars: [27, 8, 2, 1, 0] } },
  mall: { id: id(3), name: "Phoenix Mall, P2", payments: true, power: "ev_charger_only", rating: { avg: 3.9, count: 112, stars: [44, 32, 20, 10, 6] } },
  cafe: { id: id(4), name: "Bean There Café", payments: true, power: "solar_battery_inverter_ev", rating: { avg: 4.8, count: 21, stars: [18, 2, 1, 0, 0] } },
  ...Object.fromEntries(MORE_SITES.map((s, i) => [`more${i}`, { id: id(10 + i), name: s.name, payments: true, power: s.power, rating: s.rating ?? null }])),
};
type SiteKey = string;

interface SampleCharger {
  id: string;
  label: string;
  site: SiteKey;
  lat: number;
  lng: number;
  kw: number;
  public: boolean;
  price: number;
  free: number | null;
  discount: number | null;
  offer: string | null;
  address: string;
  availability: ChargerAvailability;
  status?: OwnerStatus;
  /** someone else charging there */
  other?: { startedMin: number; kwh: number; target: number | null; kw: number };
}

const CHARGERS: SampleCharger[] = [
  { id: id(101), label: "Bay A", site: "home", lat: CENTRE.lat + 0.0062, lng: CENTRE.lng - 0.0041, kw: 7.4, public: false, price: 12, free: null, discount: null, offer: null, address: "Block C basement, Green Park Residency", availability: "free" },
  { id: id(102), label: "Bay B", site: "home", lat: CENTRE.lat + 0.0063, lng: CENTRE.lng - 0.0039, kw: 7.4, public: false, price: 12, free: null, discount: null, offer: null, address: "Block C basement, Green Park Residency", availability: "plugged" },
  { id: id(201), label: "DC Fast 1", site: "hub", lat: CENTRE.lat - 0.0121, lng: CENTRE.lng + 0.0093, kw: 30, public: true, price: 18, free: null, discount: 10, offer: "10 % off before 10 am", address: "12 Rajiv Gandhi Salai, Thoraipakkam", availability: "free", status: { down: null, back: null, update: "Enter from the service road, gate 2" } },
  { id: id(202), label: "AC 2", site: "hub", lat: CENTRE.lat - 0.0123, lng: CENTRE.lng + 0.0095, kw: 7.4, public: true, price: 14, free: 2, discount: null, offer: null, address: "12 Rajiv Gandhi Salai, Thoraipakkam", availability: "free", status: { down: null, back: null, update: null, taken: { from: iso(Math.ceil((Date.now() + 40 * 60_000) / 1_800_000) * 1_800_000), to: iso(Math.ceil((Date.now() + 40 * 60_000) / 1_800_000) * 1_800_000 + 3_600_000), block: false, mine: false } } },
  { id: id(301), label: "Bay 1", site: "mall", lat: CENTRE.lat + 0.0182, lng: CENTRE.lng + 0.0121, kw: 11, public: true, price: 16, free: null, discount: null, offer: null, address: "Level P2, Phoenix Mall, Velachery", availability: "in_use", other: { startedMin: 38, kwh: 6.1, target: 15, kw: 10.4 } },
  { id: id(302), label: "Bay 2", site: "mall", lat: CENTRE.lat + 0.0184, lng: CENTRE.lng + 0.0123, kw: 22, public: true, price: 16, free: null, discount: null, offer: null, address: "Level P2, Phoenix Mall, Velachery", availability: "offline", status: { down: "maintenance", back: iso(Date.now() + 2 * DAY), update: "The new cable comes this week" } },
  { id: id(401), label: "Bay 1", site: "cafe", lat: CENTRE.lat - 0.0043, lng: CENTRE.lng - 0.0152, kw: 7.4, public: true, price: 15, free: 1, discount: null, offer: "Free 1 kWh with any coffee", address: "4 Besant Avenue, Adyar", availability: "free" },
  ...MORE_SITES.flatMap((s, i) =>
    s.chargers.map((c, k): SampleCharger => ({
      id: id((10 + i) * 100 + k + 1),
      label: c.label,
      site: `more${i}`,
      // chargers of one site stand next to each other
      lat: s.lat + k * 0.00009,
      lng: s.lng + k * 0.00012,
      kw: c.kw,
      public: !c.private,
      price: c.price,
      free: c.free ?? null,
      discount: c.discount ?? null,
      offer: c.offer ?? null,
      address: s.address,
      availability: c.state ?? "free",
      ...(c.state === "in_use" ? { other: { startedMin: 22, kwh: r2(c.kw * 0.3), target: r2(c.kw * 0.7), kw: r2(c.kw * 0.85) } } : {}),
    })),
  ),
];
/** the office's own bays, for the sample driver with a wallet */
const OFFICE = `more${MORE_SITES.findIndex((s) => s.name === "WayTara Office")}`;

const PLACES: Record<SiteKey, SitePlace> = {
  home: { facilities: ["cctv", "security"], note: "Block C basement, next to the lift", open_from: null, open_to: null, open_now: true, seller_name: null, gst_pct: null, cashback: null },
  hub: { facilities: ["restroom", "cafe", "drinking_water", "rest_area", "wifi", "air", "wheelchair"], note: "Behind the showroom, enter from the service road", open_from: null, open_to: null, open_now: true, seller_name: "WayTara Hub", gst_pct: 18, cashback: { [id(201)]: { pct: 5, max: 25 } } },
  mall: { facilities: ["restroom", "food", "shop", "parking", "atm", "play_area"], note: null, open_from: "10:00", open_to: "22:00", weekend: "hours", weekend_from: "09:00", weekend_to: "23:00", open_now: true, seller_name: "Phoenix Mall", gst_pct: 18, cashback: null },
  cafe: { facilities: ["cafe", "restroom", "wifi"], note: null, open_from: "08:00", open_to: "21:00", open_now: true, seller_name: null, gst_pct: null, cashback: null },
  ...Object.fromEntries(MORE_SITES.map((s, i) => [`more${i}`, { facilities: s.facilities, note: s.note, open_from: s.open?.[0] ?? null, open_to: s.open?.[1] ?? null, open_now: true, seller_name: s.gst ? s.name : null, gst_pct: s.gst ?? null, cashback: null }])),
};

const charger = (equipment: string) => CHARGERS.find((c) => c.id === equipment) ?? null;
/** 22 kW and more is DC on a stand; the number is made from the id */
const infoOf = (c: SampleCharger): ChargerInfo => (c.kw >= 22 ? { code: `4${c.id.slice(-5)}`, plug: "ccs2", connectors: 2, mount: "stand" } : { code: `4${c.id.slice(-5)}`, plug: "type2", connectors: 1, mount: "wall" });
/** the owner lets drivers book it */
const isBookable = (c: SampleCharger) => c.site !== "cafe" && c.status?.down == null;
const priceNow = (c: SampleCharger) => (c.discount ? r2(c.price * (1 - c.discount / 100)) : c.price);
export const isSampleSite = (site: string) => Object.values(SITES).some((s) => s.id === site);
export const sampleChargerSite = (equipment: string) => {
  const c = charger(equipment);
  return c ? SITES[c.site].id : null;
};

// ---- the drivers ------------------------------------------------------------------------------------------------------------------------

const wallet = (o: Partial<Wallet> = {}): Wallet => {
  const w: Wallet = { balance: 0, held: 0, postpaid_on: false, postpaid_limit: 0, mandate: null, postpaid_room: 0, available: 0, live: false, ...o };
  w.postpaid_room = w.postpaid_on && w.mandate === "active" ? w.postpaid_limit : 0;
  w.available = r2(Math.max(0, w.balance - w.held) + w.postpaid_room);
  return w;
};

interface Access {
  site: SiteKey;
  chargers: string[];
  name: string | null;
  label: string | null;
  billing: "free" | "statement";
  price: number | null;
  daily: number | null;
  monthly: number | null;
  ends: string | null;
  use: ChargeUse;
}

type Charge = ChargeHistory["charges"][number];
type Payment = ChargeHistory["payments"][number];

interface Persona {
  id: string;
  phone: string;
  name: string | null;
  since: string;
  wallet: Wallet;
  afterLimit: "stop" | "wallet";
  access: Access[];
  memberOf: (FamilyMember & { owner_phone: string; owner_name: string | null; owner_wallet: Wallet; owner_access: Access | null }) | null;
  members: FamilyMember[];
  charges: Charge[];
  payments: Payment[];
  entries: WalletHistory["entries"];
  limits: Profile["limits"];
  mandate: Profile["mandate"];
  email: string | null;
}

function charge(o: Partial<Charge> & { equipment: string; minutesAgo: number; minutes: number; kwh: number }): Charge {
  const c = charger(o.equipment)!;
  const start = Date.now() - o.minutesAgo * 60_000;
  const { equipment, minutesAgo, minutes, kwh, ...rest } = o;
  void minutesAgo;
  return {
    id: id(5000 + Math.round(o.minutesAgo)),
    equipment_id: equipment,
    charger: c.label,
    site: SITES[c.site].name,
    started_at: iso(start),
    ended_at: iso(start + minutes * 60_000),
    status: "completed",
    stop_reason: "EVDisconnected",
    kwh,
    source: "access",
    payment_id: null,
    amount_used: null,
    billing: null,
    statement_price: null,
    wallet_price: null,
    amount_held: null,
    kwh_held: null,
    settled_at: null,
    on_account_of: null,
    ...rest,
  };
}

function payment(o: Partial<Payment> & { n: number; minutesAgo: number; amount: number; kind: Payment["kind"] }): Payment {
  const { n, minutesAgo, ...rest } = o;
  const at = ago(minutesAgo);
  return {
    id: id(7000 + n),
    order_id: `WTC-SAMPLE-${1000 + n}`,
    site: null,
    charger: null,
    created_at: at,
    status: "paid",
    is_test: true,
    price_per_kwh: null,
    kwh_bought: null,
    payment_method: "upi",
    method_detail: { upi: { upi_id: "sample@okaxis" } },
    bank_reference: `4${String(52_000_000_000 + n * 7919)}`,
    cf_payment_id: String(5_100_000 + n),
    paid_at: at,
    kwh_delivered: null,
    amount_used: null,
    refund_amount: null,
    refund_status: null,
    refund_arn: null,
    refund_id: null,
    refund_at: null,
    refund_done_at: null,
    for_phone: null,
    ...rest,
  };
}

const noLimits = (): Profile["limits"] => ({ daily_kwh: null, weekly_kwh: null, monthly_kwh: null, total_kwh: null, total_from: ago(60 * 24 * 90), use_overall: false });

function familyUse(o: Partial<FamilyUse>): FamilyUse {
  return { left: null, extra_left: 0, in_hours: true, used_today: 0, used_week: 0, used_month: 0, used_total: 0, extra_used: 0, extra_rupees_left: 0, extra_rupees_used: 0, today_allowance: null, ...o };
}

function member(o: Partial<FamilyMember> & { n: number; phone: string; name: string }): FamilyMember {
  const { n, ...rest } = o;
  const days = Array.from({ length: 14 }, (_, i) => ({ day: new Date(Date.now() - (13 - i) * DAY).toISOString().slice(0, 10), kwh: [0, 3.2, 0, 4.1, 5.6, 0, 2.4, 6, 0, 3.8, 4.4, 0, 5.1, 2.2][(i + n) % 14] }));
  return {
    id: id(8000 + n),
    daily_kwh: 6,
    weekly_kwh: 30,
    monthly_kwh: null,
    total_kwh: null,
    hours_from: "06:00",
    hours_to: "22:00",
    carry_forward: false,
    extra_kwh: 0,
    extra_rupees: 0,
    added_at: ago(60 * 24 * 40),
    signed_up: true,
    use: familyUse({ left: 6, used_week: 12.4, used_month: 41.2, used_total: 96.5, today_allowance: 6 }),
    spent_month: 0,
    days,
    ...rest,
  };
}

function persona(s: Scenario): Persona {
  const base: Persona = {
    id: id(900),
    phone: "+919000000100",
    name: null,
    since: ago(60 * 24 * 60),
    wallet: wallet(),
    afterLimit: "stop",
    access: [],
    memberOf: null,
    members: [],
    charges: [],
    payments: [],
    entries: [],
    limits: noLimits(),
    mandate: null,
    email: null,
  };
  const home = SITES.home;
  void home;
  switch (s) {
    case "visitor":
    case "new":
      return { ...base, id: id(901), phone: "+919000000101", since: ago(3) };
    case "free":
      return {
        ...base,
        id: id(902),
        phone: "+919000000102",
        name: "Priya",
        email: "priya@example.com",
        access: [
          {
            site: "home",
            chargers: [id(101), id(102)],
            name: "Priya, flat C-402",
            label: null,
            billing: "free",
            price: null,
            daily: 10,
            monthly: 200,
            ends: null,
            use: { used_today: 3.2, used_month: 46.8, left_today: 6.8, left_month: 153.2 },
          },
        ],
        charges: [
          charge({ equipment: id(101), minutesAgo: 190, minutes: 30, kwh: 3.2, billing: "free" }),
          charge({ equipment: id(102), minutesAgo: 60 * 24 + 300, minutes: 75, kwh: 8.9, billing: "free", stop_reason: "Local" }),
          charge({ equipment: id(101), minutesAgo: 60 * 24 * 3 + 120, minutes: 60, kwh: 7.1, billing: "free" }),
          charge({ equipment: id(101), minutesAgo: 60 * 24 * 6 + 600, minutes: 82, kwh: 10, billing: "free", stop_reason: "Remote" }),
          charge({ equipment: id(401), minutesAgo: 60 * 24 * 9 + 200, minutes: 9, kwh: 1, source: "free" }),
          charge({ equipment: id(102), minutesAgo: 60 * 24 * 12 + 90, minutes: 66, kwh: 6.4, billing: "free" }),
        ],
      };
    case "guest":
      return {
        ...base,
        id: id(903),
        phone: "+919000000103",
        name: "Karthik",
        email: "karthik@example.com",
        access: [
          {
            site: "home",
            chargers: [id(102)],
            name: "Karthik",
            label: "Guest of flat C-402",
            billing: "statement",
            price: 12,
            daily: 8,
            monthly: null,
            ends: iso(Date.now() + 4 * DAY + 5 * 3_600_000),
            use: { used_today: 0, used_month: 11.5, left_today: 8, left_month: null, left_stay: 20.5 },
          },
        ],
        charges: [
          charge({ equipment: id(102), minutesAgo: 60 * 20, minutes: 70, kwh: 6.3, billing: "statement", statement_price: 12 }),
          charge({ equipment: id(102), minutesAgo: 60 * 44, minutes: 50, kwh: 5.2, billing: "statement", statement_price: 12, stop_reason: "Local" }),
        ],
      };
    case "family": {
      const ownerWallet = wallet({ balance: 1850 });
      const ownerAccess: Access = {
        site: "home",
        chargers: [id(101), id(102)],
        name: "Arun, flat C-402",
        label: null,
        billing: "free",
        price: null,
        daily: 12,
        monthly: 250,
        ends: null,
        use: { used_today: 2.4, used_month: 88.1, left_today: 9.6, left_month: 161.9 },
      };
      return {
        ...base,
        id: id(904),
        phone: "+919000000104",
        name: "Divya",
        email: "divya@example.com",
        memberOf: {
          ...member({
            n: 1,
            phone: "+919000000104",
            name: "Divya",
            extra_kwh: 5,
            extra_rupees: 300,
            use: familyUse({ left: 3.6, extra_left: 5, used_today: 2.4, used_week: 14.2, used_month: 38.6, used_total: 120.4, extra_rupees_left: 300, today_allowance: 6 }),
            spent_month: 214.5,
          }),
          owner_phone: "+919000000105",
          owner_name: "Arun",
          owner_wallet: ownerWallet,
          owner_access: ownerAccess,
        },
        charges: [
          charge({ equipment: id(101), minutesAgo: 240, minutes: 22, kwh: 2.4, source: "family", on_account_of: "+919000000105" }),
          charge({ equipment: id(201), minutesAgo: 60 * 26, minutes: 18, kwh: 8.5, source: "wallet", on_account_of: "+919000000105", wallet_price: 16.2, amount_held: 162, kwh_held: 10, amount_used: 137.7, settled_at: ago(60 * 26 - 20), stop_reason: "Local" }),
          charge({ equipment: id(101), minutesAgo: 60 * 24 * 2 + 30, minutes: 50, kwh: 6, source: "family", on_account_of: "+919000000105", stop_reason: "Remote" }),
          charge({ equipment: id(401), minutesAgo: 60 * 24 * 5, minutes: 40, kwh: 5.1, source: "wallet", on_account_of: "+919000000105", wallet_price: 15, amount_held: 90, kwh_held: 6, amount_used: 76.5, settled_at: ago(60 * 24 * 5 - 42) }),
        ],
      };
    }
    case "wallet": {
      const w = wallet({ balance: 2450, postpaid_on: true, postpaid_limit: 1000, mandate: "active" });
      return {
        ...base,
        id: id(906),
        phone: "+919000000106",
        name: "Rahul",
        email: "rahul@example.com",
        access: [{ site: OFFICE, chargers: CHARGERS.filter((c) => c.site === OFFICE && !c.public).map((c) => c.id), name: "Rahul, WayTara team", label: null, billing: "free", price: null, daily: 15, monthly: 300, ends: null, use: { used_today: 4.5, used_month: 71.2, left_today: 10.5, left_month: 228.8 } }],
        wallet: w,
        afterLimit: "wallet",
        limits: { daily_kwh: null, weekly_kwh: 60, monthly_kwh: 150, total_kwh: null, total_from: ago(60 * 24 * 90), use_overall: false },
        mandate: { status: "active", max_amount: 1000, created_at: ago(60 * 24 * 20), subscription_id: "WTC-SUB-SAMPLE-1" },
        members: [
          member({ n: 2, phone: "+919000000107", name: "Meera", extra_kwh: 4, spent_month: 312.4, use: familyUse({ left: 2.1, extra_left: 4, used_today: 3.9, used_week: 18.7, used_month: 52.3, used_total: 140.2, today_allowance: 6 }) }),
          member({ n: 3, phone: "+919000000108", name: "Dad", daily_kwh: 4, weekly_kwh: null, hours_from: "08:00", hours_to: "20:00", signed_up: false, spent_month: 0, use: familyUse({ left: 4, in_hours: true, today_allowance: 4 }), days: [] }),
        ],
        charges: [
          charge({ equipment: id(201), minutesAgo: 300, minutes: 24, kwh: 11.2, source: "wallet", wallet_price: 16.2, amount_held: 243, kwh_held: 15, amount_used: 181.44, settled_at: ago(270), stop_reason: "Local" }),
          charge({ equipment: id(401), minutesAgo: 60 * 24 + 200, minutes: 55, kwh: 6.8, source: "wallet", wallet_price: 15, amount_held: 150, kwh_held: 10, amount_used: 102, settled_at: ago(60 * 24 + 140) }),
          charge({ equipment: id(202), minutesAgo: 60 * 24 * 3 + 100, minutes: 15, kwh: 2, source: "free" }),
          charge({ equipment: id(301), minutesAgo: 60 * 24 * 4 + 400, minutes: 48, kwh: 8.1, source: "paid", payment_id: id(7003), amount_used: 129.6, stop_reason: "Remote", gst_pct: 18, gst_amount: 19.77, gstin: "33ABCDE1234F1Z5", seller_name: "Phoenix Mall" }),
          charge({ equipment: id(201), minutesAgo: 60 * 24 * 8 + 60, minutes: 30, kwh: 14.6, source: "wallet", wallet_price: 16.2, amount_held: 324, kwh_held: 20, amount_used: 236.52, settled_at: ago(60 * 24 * 8 + 28) }),
        ],
        payments: [
          payment({ n: 1, minutesAgo: 60 * 24 * 2, kind: "topup", amount: 1000 }),
          payment({ n: 2, minutesAgo: 60 * 24 * 10, kind: "topup", amount: 2000, payment_method: "upi", method_detail: { upi: { upi_id: "rahul@okhdfcbank" } } }),
          payment({ n: 3, minutesAgo: 60 * 24 * 4 + 410, kind: "charge", amount: 192, site: SITES.mall.name, charger: "Bay 1", price_per_kwh: 16, kwh_bought: 12, kwh_delivered: 8.1, amount_used: 129.6, refund_amount: 62.4, refund_status: "SUCCESS", refund_arn: "ARN-SAMPLE-55120", refund_id: "rf-sample-3", refund_at: ago(60 * 24 * 4 + 350), refund_done_at: ago(60 * 24 * 4 + 300) }),
        ],
        entries: [
          { id: id(6001), kind: "charge", amount: -181.44, is_test: true, note: null, created_at: ago(270), by_phone: null, order_id: null, payment_method: null, method_detail: null, cf_payment_id: null, bank_reference: null, kwh_charged: 11.2, price_per_kwh: 16.2, session_id: id(5300), site: SITES.hub.name, charger: "DC Fast 1", withdraw_status: null },
          { id: id(6002), kind: "charge", amount: -96.6, is_test: true, note: null, created_at: ago(60 * 8), by_phone: "+919000000107", order_id: null, payment_method: null, method_detail: null, cf_payment_id: null, bank_reference: null, kwh_charged: 6.9, price_per_kwh: 14, session_id: null, site: SITES.hub.name, charger: "AC 2", withdraw_status: null },
          { id: id(6003), kind: "topup", amount: 1000, is_test: true, note: null, created_at: ago(60 * 24 * 2), by_phone: null, order_id: "WTC-SAMPLE-1001", payment_method: "upi", method_detail: { upi: { upi_id: "sample@okaxis" } }, cf_payment_id: "5100001", bank_reference: "452000007919", kwh_charged: null, price_per_kwh: null, session_id: null, site: null, charger: null, withdraw_status: null },
          { id: id(6004), kind: "charge", amount: -102, is_test: true, note: null, created_at: ago(60 * 24 + 140), by_phone: null, order_id: null, payment_method: null, method_detail: null, cf_payment_id: null, bank_reference: null, kwh_charged: 6.8, price_per_kwh: 15, session_id: null, site: SITES.cafe.name, charger: "Bay 1", withdraw_status: null },
          { id: id(6005), kind: "withdraw", amount: -500, is_test: true, note: "Back to the UPI it came from", created_at: ago(60 * 24 * 6), by_phone: null, order_id: null, payment_method: null, method_detail: null, cf_payment_id: null, bank_reference: null, kwh_charged: null, price_per_kwh: null, session_id: null, site: null, charger: null, withdraw_status: "done" },
          { id: id(6006), kind: "charge", amount: -236.52, is_test: true, note: null, created_at: ago(60 * 24 * 8 + 28), by_phone: null, order_id: null, payment_method: null, method_detail: null, cf_payment_id: null, bank_reference: null, kwh_charged: 14.6, price_per_kwh: 16.2, session_id: null, site: SITES.hub.name, charger: "DC Fast 1", withdraw_status: null },
          { id: id(6007), kind: "topup", amount: 2000, is_test: true, note: null, created_at: ago(60 * 24 * 10), by_phone: null, order_id: "WTC-SAMPLE-1002", payment_method: "upi", method_detail: { upi: { upi_id: "rahul@okhdfcbank" } }, cf_payment_id: "5100002", bank_reference: "452000015838", kwh_charged: null, price_per_kwh: null, session_id: null, site: null, charger: null, withdraw_status: null },
          { id: id(6008), kind: "adjust", amount: 200, is_test: true, note: "Welcome credit", created_at: ago(60 * 24 * 20), by_phone: null, order_id: null, payment_method: null, method_detail: null, cf_payment_id: null, bank_reference: null, kwh_charged: null, price_per_kwh: null, session_id: null, site: null, charger: null, withdraw_status: null },
        ],
      };
    }
    case "upi":
      return {
        ...base,
        id: id(907),
        phone: "+919000000109",
        name: "Sneha",
        email: "sneha@example.com",
        charges: [
          charge({ equipment: id(201), minutesAgo: 60 * 5, minutes: 21, kwh: 9.4, source: "paid", payment_id: id(7011), amount_used: 152.28, stop_reason: "Local" }),
          charge({ equipment: id(301), minutesAgo: 60 * 24 * 2 + 100, minutes: 52, kwh: 9, source: "paid", payment_id: id(7012), amount_used: 144 }),
          charge({ equipment: id(401), minutesAgo: 60 * 24 * 6, minutes: 9, kwh: 1, source: "free" }),
        ],
        payments: [
          payment({ n: 11, minutesAgo: 60 * 5 + 5, kind: "charge", amount: 243, site: SITES.hub.name, charger: "DC Fast 1", price_per_kwh: 16.2, kwh_bought: 15, kwh_delivered: 9.4, amount_used: 152.28, refund_amount: 90.72, refund_status: "PENDING", refund_id: "rf-sample-11", refund_at: ago(60 * 5 - 22) }),
          payment({ n: 12, minutesAgo: 60 * 24 * 2 + 110, kind: "charge", amount: 144, site: SITES.mall.name, charger: "Bay 1", price_per_kwh: 16, kwh_bought: 9, kwh_delivered: 9, amount_used: 144 }),
          payment({ n: 13, minutesAgo: 60 * 24 * 9, kind: "charge", amount: 300, status: "failed", paid_at: null, site: SITES.hub.name, charger: "DC Fast 1", price_per_kwh: 18, kwh_bought: 16.67, bank_reference: null, cf_payment_id: null }),
        ],
      };
  }
}

// ---- the simulated charge ---------------------------------------------------------------------------------------------------------------

function runNow(run: Run) {
  const c = charger(run.e)!;
  const kw = r2(c.kw * 0.95);
  const end = run.x ?? Date.now();
  const kwh = r3(Math.min(run.k, ((end - run.t) / 3_600_000) * kw * SPEED));
  const reached = kwh >= run.k;
  const endedAt = run.x ?? (reached ? run.t + (run.k / (kw * SPEED)) * 3_600_000 : null);
  return { c, kw, kwh, ended: endedAt !== null, endedAt, reached };
}

function runCharge(p: Persona, run: Run): Charge {
  const n = runNow(run);
  const price = run.p ?? null;
  const used = price !== null ? r2(n.kwh * price) : null;
  return charge({
    equipment: run.e,
    minutesAgo: (Date.now() - run.t) / 60_000,
    minutes: ((n.endedAt ?? Date.now()) - run.t) / 60_000,
    kwh: n.kwh,
    id: id(9001),
    ended_at: n.endedAt !== null ? iso(n.endedAt) : null,
    status: n.ended ? "completed" : "active",
    stop_reason: n.ended ? (run.x ? "Remote" : "EVDisconnected") : null,
    source: run.s,
    billing: run.s === "access" ? (p.access[0]?.billing ?? "free") : null,
    statement_price: run.s === "access" ? (p.access[0]?.price ?? null) : null,
    payment_id: run.s === "paid" ? id(7900) : null,
    amount_used: n.ended ? used : null,
    wallet_price: run.s === "wallet" ? price : null,
    amount_held: run.s === "wallet" && price !== null ? r2(run.k * price) : null,
    kwh_held: run.s === "wallet" ? run.k : null,
    settled_at: run.s === "wallet" && n.ended ? iso(n.endedAt!) : null,
    on_account_of: p.memberOf && (run.s === "family" || run.s === "wallet") ? p.memberOf.owner_phone : null,
  });
}

const CARS: Partial<Record<Scenario, SavedCar[]>> = {
  free: [{ id: id(9501), name: "Tata Tiago EV", plate: null, battery_kwh: 24 }],
  guest: [{ id: id(9502), name: "MG Windsor EV", plate: null, battery_kwh: 38 }],
  family: [{ id: id(9503), name: "Tata Nexon EV", plate: null, battery_kwh: 45 }],
  wallet: [{ id: id(9504), name: "Tata Nexon EV", plate: null, battery_kwh: 45 }, { id: id(9505), name: "Mahindra BE 6", plate: null, battery_kwh: 59 }],
  upi: [{ id: id(9506), name: "MG Comet EV", plate: null, battery_kwh: 17.3 }],
};
let made = 0;
const newId = () => id((Date.now() % 1e10) * 100 + (made++ % 100));

/** What savedCall needs to know of the sample world. */
const placeOf = (s: Scenario, p: Persona): Place => ({
  names: (e) => {
    const c = charger(e);
    return c ? { charger: c.label, site: SITES[c.site].name, bookable: isBookable(c) } : null;
  },
  cars: CARS[s] ?? [],
  members: persona(s).members.map((m) => ({ id: m.id, phone: m.phone, name: m.name, daily_kwh: m.daily_kwh, weekly_kwh: m.weekly_kwh, monthly_kwh: m.monthly_kwh, hours_from: m.hours_from, hours_to: m.hours_to, carry_forward: m.carry_forward, extra_kwh: m.extra_kwh })),
  balance: r2(p.wallet.balance - p.wallet.held),
  taken: (e) => {
    const t = charger(e)?.status?.taken;
    return t ? [{ from: Date.parse(t.from), to: Date.parse(t.to) }] : [];
  },
});

/** The persona with what was saved in this browser. */
function withSaved(p: Persona, v: Saved): Persona {
  const before = new Map(p.members.map((m) => [m.id, m]));
  const money = (v.money ?? []).reduce((a, m) => a + m.amount, 0);
  return {
    ...p,
    name: v.name === undefined ? p.name : v.name,
    email: v.email === undefined ? p.email : v.email,
    limits: v.limits ? { ...p.limits, ...v.limits } : p.limits,
    memberOf: v.left ? null : p.memberOf,
    members: v.members ? v.members.map((m, i) => ({ ...(before.get(m.id) ?? member({ n: 20 + i, phone: m.phone, name: m.name ?? "", signed_up: false, use: familyUse({ left: m.daily_kwh }), days: [] })), ...m })) : p.members,
    wallet: money ? wallet({ ...p.wallet, balance: r2(p.wallet.balance + money) }) : p.wallet,
    entries: [...(v.money ?? []).map((m, i) => ({ id: id(6100 + i), kind: m.amount > 0 ? ("topup" as const) : ("withdraw" as const), amount: m.amount, is_test: true, note: null, created_at: iso(m.at), by_phone: null, order_id: null, payment_method: m.amount > 0 ? "upi" : null, method_detail: null, cf_payment_id: null, bank_reference: null, kwh_charged: null, price_per_kwh: null, session_id: null, site: null, charger: null, withdraw_status: null })).reverse(), ...p.entries],
  };
}

async function world(s: Scenario) {
  const saved = await readSaved();
  const p = withSaved(persona(s), saved);
  const st = await readState();
  const run = st.run && charger(st.run.e) ? st.run : null;
  const live = run && !runNow(run).ended ? run : null;
  if (run) {
    p.charges = [runCharge(p, run), ...p.charges];
    if (run.s === "paid" && runNow(run).ended && run.p) {
      const n = runNow(run);
      p.payments = [
        payment({ n: 900, minutesAgo: (Date.now() - run.t) / 60_000 + 1, kind: "charge", amount: r2(run.k * run.p), site: SITES[n.c.site].name, charger: n.c.label, price_per_kwh: run.p, kwh_bought: run.k, kwh_delivered: n.kwh, amount_used: r2(n.kwh * run.p), refund_amount: r2((run.k - n.kwh) * run.p) || null, refund_status: run.k - n.kwh > 0.01 ? "PENDING" : null }),
        ...p.payments,
      ];
    }
  }
  // money held for a wallet charge that is still running
  if (live && live.s === "wallet" && live.p) {
    const held = r2(live.k * live.p);
    if (p.memberOf) p.memberOf.owner_wallet = wallet({ ...p.memberOf.owner_wallet, held });
    else p.wallet = wallet({ ...p.wallet, held });
  }
  return { p, st, live, saved };
}

// ---- answers in the shapes the screens expect -----------------------------------------------------------------------------------------

const accessFor = (p: Persona, c: SampleCharger) => p.access.find((a) => a.site === c.site && a.chargers.includes(c.id)) ?? null;

function totals(p: Persona) {
  const month = Date.now() - 30 * DAY;
  const done = p.charges.filter((c) => c.kwh !== null);
  const inMonth = done.filter((c) => Date.parse(c.started_at) >= month);
  const spent = (list: Charge[]) => r2(list.reduce((a, c) => a + (c.amount_used ?? (c.statement_price && c.kwh ? c.statement_price * c.kwh : 0)), 0));
  return {
    totals: { charges: done.length, kwh: r3(done.reduce((a, c) => a + (c.kwh ?? 0), 0)), month_charges: inMonth.length, month_kwh: r3(inMonth.reduce((a, c) => a + (c.kwh ?? 0), 0)) },
    spent: { total: spent(done), month: spent(inMonth) },
  };
}

function account(p: Persona): ChargeAccount {
  const t = totals(p);
  return {
    driver: { id: p.id, phone: p.phone, name: p.name, after_limit: p.afterLimit, since: p.since },
    wallet: p.wallet,
    family: p.memberOf ? { ...p.memberOf, owner_phone: p.memberOf.owner_phone, owner_wallet: p.memberOf.owner_wallet } : null,
    members: p.members.length,
    access: p.access.map((a) => ({
      site_id: SITES[a.site].id,
      site_name: SITES[a.site].name,
      name: a.name,
      status: "active" as const,
      daily_kwh: a.daily,
      monthly_kwh: a.monthly,
      billing: a.billing,
      price_per_kwh: a.price,
      after_limit: "stop" as const,
      use: a.use,
    })),
    ...t,
  };
}

function history(p: Persona): ChargeHistory {
  return { phone: p.phone, charges: p.charges, payments: p.payments };
}

function walletHistory(p: Persona, live: Run | null): WalletHistory {
  const c = live ? charger(live.e) : null;
  return {
    wallet: p.wallet,
    entries: p.entries,
    holds: live && live.s === "wallet" && live.p && !p.memberOf ? [{ pass_id: id(9002), amount_held: r2(live.k * live.p), kwh_held: live.k, charger: c?.label ?? null, created_at: iso(live.t) }] : [],
  };
}

function familyList(p: Persona): FamilyList {
  const { owner_wallet, owner_access, ...m } = p.memberOf ?? ({} as NonNullable<Persona["memberOf"]>);
  void owner_wallet;
  void owner_access;
  return { phone: p.phone, max: 3, members: p.members, member_of: p.memberOf ? m : null };
}

function profile(p: Persona): Profile {
  const week = new Date();
  week.setDate(week.getDate() + ((8 - week.getDay()) % 7 || 7));
  const month = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1);
  const used = p.limits.monthly_kwh ? { today: 11.2, week: 18, month: 62, total: 410.5 } : { today: 0, week: 0, month: 0, total: 0 };
  return {
    driver: { id: p.id, phone: p.phone, name: p.name, email: p.email, since: p.since, after_limit: p.afterLimit, postpaid_on: p.wallet.postpaid_on, postpaid_limit: p.wallet.postpaid_limit },
    limits: p.limits,
    used,
    resets: { day: iso(new Date().setHours(24, 0, 0, 0)), week: iso(week.setHours(0, 0, 0, 0)), month: month.toISOString() },
    mandate: p.mandate,
    collections: p.mandate ? [{ payment_id: id(7101), amount: 214.5, status: "SUCCESS", created_at: ago(60 * 24 * 12) }] : [],
    wallet: p.wallet,
  };
}

function myLimitLeft(p: Persona): number | null {
  const l = p.limits;
  if (!l.daily_kwh && !l.weekly_kwh && !l.monthly_kwh && !l.total_kwh) return null;
  const used = profile(p).used;
  const lefts = [l.daily_kwh && l.daily_kwh - used.today, l.weekly_kwh && l.weekly_kwh - used.week, l.monthly_kwh && l.monthly_kwh - used.month, l.total_kwh && l.total_kwh - used.total].filter((x): x is number => typeof x === "number");
  return r3(Math.max(0, Math.min(...lefts)));
}

function view(p: Persona, st: State, live: Run | null, c: SampleCharger): ChargeView {
  const a = accessFor(p, c);
  const run = live && live.e === c.id ? runNow(live) : null;
  const fam = p.memberOf;
  const famAccess = fam?.owner_access && fam.owner_access.site === c.site && fam.owner_access.chargers.includes(c.id) ? fam.owner_access : null;
  const freeUsed = p.charges.filter((x) => x.equipment_id === c.id && x.source === "free" && Date.now() - Date.parse(x.started_at) < DAY).reduce((s, x) => s + (x.kwh ?? 0), 0);
  const price = priceNow(c);
  return {
    driver: { id: p.id, phone: p.phone, name: p.name, after_limit: p.afterLimit },
    charger: { id: c.id, label: c.label, site_id: SITES[c.site].id, site_name: SITES[c.site].name, latitude: c.lat, longitude: c.lng, public: c.public, price_per_kwh: c.price, free_kwh_day: c.free, discount_pct: c.discount, offer: c.offer },
    payments_on: SITES[c.site].payments,
    test_mode: false,
    access: a
      ? { id: id(9100), status: "active", name: a.name, label: a.label, daily_kwh: a.daily, monthly_kwh: a.monthly, billing: a.billing, price_per_kwh: a.price, after_limit: "stop", use: a.use, ends_at: a.ends }
      : null,
    free: c.free ? { kwh_day: c.free, left_today: r3(Math.max(0, c.free - freeUsed)) } : null,
    price_per_kwh: c.public || a ? price : null,
    open: run
      ? { session_id: id(9001), started_at: iso(live!.t), target_kwh: live!.k, kwh: run.kwh, source: live!.s, payment_id: live!.s === "paid" ? id(7900) : null, price_per_kwh: live!.s === "wallet" ? (live!.p ?? null) : null, amount_held: live!.s === "wallet" && live!.p ? r2(live!.k * live!.p) : null }
      : null,
    unused_payment: st.paid && st.paid.e === c.id ? { id: id(7900), kwh_bought: st.paid.kwh, amount: st.paid.amount, paid_at: iso(st.paid.at) } : null,
    wallet: c.public || a ? p.wallet : null,
    family: fam
      ? {
          owner_phone: fam.owner_phone,
          owner_name: fam.owner_name,
          use: fam.use,
          limits: { daily_kwh: fam.daily_kwh, weekly_kwh: fam.weekly_kwh, monthly_kwh: fam.monthly_kwh, total_kwh: fam.total_kwh, hours_from: fam.hours_from, hours_to: fam.hours_to },
          access: famAccess ? { status: "active", daily_kwh: famAccess.daily, monthly_kwh: famAccess.monthly, use: famAccess.use } : null,
          wallet: c.public || famAccess ? fam.owner_wallet : null,
          price_per_kwh: price,
        }
      : null,
    availability: run ? "yours" : c.availability,
    status: c.status ?? null,
    kw: run ? run.kw : (c.other?.kw ?? null),
    kwh_now: run ? run.kwh : null,
  };
}

export async function sampleChargeView(token: string, equipment: string) {
  const s = tokenScenario(token)!;
  const c = charger(equipment);
  if (!c) return { ok: false as const, message: "This charger was not found.", signedOut: false, status: 404 };
  const { p, st, live } = await world(s);
  const seen = view(p, st, live, c);
  if (seen.availability === "free") {
    const now = Date.now();
    const since = st.look?.e === c.id && now - st.look.t < LOOKING ? st.look.t : null;
    // a page of the old site cannot keep it, only its own calls can
    if (since === null) await writeState({ ...st, look: { e: c.id, t: now } }).catch(() => undefined);
    else if (now - since > PLUG_AFTER) seen.availability = "plugged";
  }
  return { ok: true as const, view: { ...seen, place: PLACES[c.site] } };
}

export async function sampleBoard(site: string, token: string | null): Promise<SiteBoard | null> {
  const key = (Object.keys(SITES) as SiteKey[]).find((k) => SITES[k].id === site);
  if (!key) return null;
  const s = tokenScenario(token);
  const w = s ? await world(s) : null;
  const chargers: BoardCharger[] = CHARGERS.filter((c) => c.site === key).map((c) => {
    const mine = w && w.live && w.live.e === c.id ? runNow(w.live) : null;
    const other = !mine && c.other ? c.other : null;
    const a = w ? accessFor(w.p, c) : null;
    const fam = w?.p.memberOf?.owner_access;
    const famHere = !!fam && fam.site === c.site && fam.chargers.includes(c.id);
    return {
      id: c.id,
      label: c.label,
      ratedKw: c.kw,
      public: c.public,
      price: c.price,
      freeKwhDay: c.free,
      availability: mine ? "yours" : c.availability,
      status: c.status ?? null,
      running: mine
        ? { startedAt: iso(w!.live!.t), targetKwh: w!.live!.k, kwh: mine.kwh, kw: mine.kw, mine: true, minutesLeft: Math.max(1, Math.round(((w!.live!.k - mine.kwh) / (mine.kw * SPEED)) * 60)) }
        : other
          ? { startedAt: ago(other.startedMin), targetKwh: other.target, kwh: other.kwh, kw: other.kw, mine: false, minutesLeft: other.target ? Math.round(((other.target - other.kwh) / other.kw) * 60) : null }
          : null,
      mine: w
        ? {
            access: !!a,
            free: (a?.billing === "free") || !!c.free,
            pay: c.public || !!a,
            price: a?.price ?? priceNow(c),
            wallet: c.public || a ? (w.p.memberOf?.owner_wallet.available ?? w.p.wallet.available) : null,
            family: famHere,
          }
        : null,
    };
  });
  return { siteId: SITES[key].id, siteName: SITES[key].name, paymentsOn: SITES[key].payments, testMode: false, driver: w ? { id: w.p.id, phone: w.p.phone } : null, chargers };
}

export async function sampleBoards(token: string, max = 4) {
  const s = tokenScenario(token)!;
  const { p, live } = await world(s);
  const order: SiteKey[] = [];
  const add = (k: SiteKey) => !order.includes(k) && order.push(k);
  if (live) add(charger(live.e)!.site);
  for (const c of p.charges) add(charger(c.equipment_id)!.site);
  for (const a of p.access) add(a.site);
  if (p.memberOf?.owner_access) add(p.memberOf.owner_access.site);
  const boards = (await Promise.all(order.slice(0, max).map((k) => sampleBoard(SITES[k].id, token)))).filter((b): b is SiteBoard => b !== null);
  return { phone: p.phone, boards, history: history(p) };
}

const km = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const rad = Math.PI / 180;
  const x = Math.sin(((bLat - aLat) * rad) / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(x));
};

export async function sampleFind(lat: number | null, lng: number | null, q: string | null, limit: number): Promise<FoundCharger[]> {
  const s = await sampleScenario();
  const p = s && s !== "visitor" ? persona(s) : null;
  const reg = (c: SampleCharger): Registered | null => {
    const own = p ? accessFor(p, c) : null;
    const fam = p?.memberOf?.owner_access;
    const a = own ?? (fam && fam.site === c.site && fam.chargers.includes(c.id) ? fam : null);
    return a ? { family: !own, billing: a.billing, daily_kwh: a.daily, monthly_kwh: a.monthly, after_limit: "stop" } : null;
  };
  const words = (q ?? "").toLowerCase().trim();
  return CHARGERS.filter((c) => c.public || reg(c))
    .filter((c) => !words || infoOf(c).code === readCode(words) || `${SITES[c.site].name} ${c.label} ${c.address}`.toLowerCase().includes(words))
    .map((c) => ({
      id: c.id,
      label: c.label,
      site_id: SITES[c.site].id,
      site_name: SITES[c.site].name,
      latitude: c.lat,
      longitude: c.lng,
      address: c.address,
      rated_kw: c.kw,
      price_per_kwh: c.price,
      discount_pct: c.discount,
      offer: c.offer,
      free_kwh_day: c.free,
      price_now: (p && accessFor(p, c)?.price) || priceNow(c),
      private: !c.public,
      bookable: isBookable(c),
      registered: reg(c),
      busy: c.availability === "in_use",
      availability: c.availability,
      status: c.status ?? null,
      power: SITES[c.site].power,
      rating: SITES[c.site].rating,
      free_in_min: c.availability === "in_use" ? 25 : undefined,
      place: PLACES[c.site],
      info: infoOf(c),
      distance_km: lat !== null && lng !== null ? r2(km(lat, lng, c.lat, c.lng)) : null,
    }))
    .sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0) || a.site_name.localeCompare(b.site_name))
    .slice(0, limit);
}

// ---- the database calls, answered ---------------------------------------------------------------------------------------------------------

const NOT_SAVED = { code: "SAMPLE", message: "Sample data is on, so this is not saved. Turn sample data off to use your own account." };

/** A database call made with a sample token: reads get the sample data; a charge or a test payment is simulated; anything else is refused. */
export async function sampleRpc(fn: string, args: Record<string, unknown>): Promise<{ data: unknown; error: { code: string; message: string } | null }> {
  const s = tokenScenario(args.p_token)!;
  const { p, st, live, saved } = await world(s);
  const ok = (data: unknown) => ({ data, error: null });
  switch (fn) {
    case "charge_history":
      return ok(history(p));
    case "charge_account":
      return ok(account(p));
    case "charge_wallet_history":
      return ok(walletHistory(p, live));
    case "charge_family_list":
      return ok(familyList(p));
    case "charge_profile":
      return ok(profile(p));
    case "charge_my_limit_left":
      return ok(myLimitLeft(p));
    case "charge_view": {
      const c = charger(String(args.p_equipment));
      return c ? ok(view(p, st, live, c)) : { data: null, error: { code: "P0002", message: "This charger was not found." } };
    }
    case "charge_payment_create": {
      const c = charger(String(args.p_equipment));
      if (!c) return { data: null, error: { code: "P0002", message: "This charger was not found." } };
      const price = accessFor(p, c)?.price ?? priceNow(c);
      const kwh = typeof args.p_kwh === "number" ? args.p_kwh : typeof args.p_amount === "number" ? r3(args.p_amount / price) : 5;
      const amount = r2(kwh * price);
      await writeState({ ...st, paid: { e: c.id, kwh, amount, at: Date.now() } });
      return ok({ id: id(7900), order_id: "WTC-SAMPLE-PAY", amount, kwh, phone: p.phone, driver_id: p.id, test: true });
    }
    case "charge_begin": {
      const c = charger(String(args.p_equipment));
      if (!c) return { data: null, error: { code: "P0002", message: "This charger was not found." } };
      if (live) return { data: null, error: { code: "55000", message: "You already have a charge running." } };
      if (c.status?.down) return { data: null, error: { code: "55000", message: `This charger is ${DOWN_TEXT[c.status.down].toLowerCase()}.` } };
      if (c.availability === "offline") return { data: null, error: { code: "55000", message: "This charger is offline right now." } };
      if (c.availability === "in_use") return { data: null, error: { code: "55000", message: "Someone else is charging here." } };
      const src = String(args.p_source) as Run["s"];
      const asked = typeof args.p_kwh === "number" ? args.p_kwh : null;
      const a = accessFor(p, c);
      let k: number;
      let price: number | null = null;
      if (src === "paid") {
        if (!st.paid || st.paid.e !== c.id) return { data: null, error: { code: "P0002", message: "The payment for this charge was not found." } };
        k = st.paid.kwh;
        price = r2(st.paid.amount / st.paid.kwh);
      } else if (src === "wallet") {
        price = priceNow(c);
        const w = args.p_from_owner === true && p.memberOf ? p.memberOf.owner_wallet : p.wallet;
        k = r3(Math.min(200, asked ?? 200, w.available / price));
        if (k < 0.5) return { data: null, error: { code: "54000", message: "Add money to the wallet to charge here." } };
      } else if (src === "free") {
        k = c.free ?? 1;
      } else if (src === "family") {
        k = r3(Math.max(0.5, p.memberOf?.use.left ?? 6));
      } else {
        k = r3(Math.max(0.5, a?.use.left_today ?? 10));
      }
      await writeState({ run: { e: c.id, t: Date.now(), k, s: src, p: price } });
      // a booking for now is used up by this charge
      const now = Date.now();
      if (openBookings(saved, now).some((b) => b.equipment_id === c.id && b.start - now < 15 * 60_000))
        await writeSaved({ ...saved, bookings: (saved.bookings ?? []).map((b) => (b.equipment_id === c.id && b.state === "booked" && b.start - now < 15 * 60_000 && b.end > now ? { ...b, state: "used" } : b)) });
      return ok({ pass_id: id(9002), kwh: k, price_per_kwh: price, token: "sample-session" });
    }
    case "charge_begin_undo":
      await writeState({});
      return ok(true);
    case "charge_stop_token":
      if (!live || live.e !== String(args.p_equipment)) return { data: null, error: { code: "P0002", message: "There is no charge of yours running here." } };
      await writeState({ ...st, run: { ...live, x: Date.now() } });
      return ok("sample-session");
    case "charge_driver_sign_out":
      return ok(true);
    default: {
      const r = savedCall(fn, args, saved, placeOf(s, p), Date.now(), newId);
      if (!r) return { data: null, error: NOT_SAVED };
      if ("error" in r) return { data: null, error: { code: r.code ?? "55000", message: r.error } };
      if (r.saved) await writeSaved(r.saved);
      return ok(r.data);
    }
  }
}

export function sampleReviews(site: string): PublicReview[] {
  if (!Object.values(SITES).some((s) => s.id === site && s.rating)) return [];
  return [
    { name: "Karthik", stars: 5, at: ago(60 * 24 * 3), text: "Easy to find and it started at the first try.", reply: null },
    { name: "Rahul", stars: 4, at: ago(60 * 24 * 16), text: "Good charger. The bay is a bit narrow for a big SUV.", reply: "Thank you. Bay 2 is wider, please take that one." },
  ];
}
