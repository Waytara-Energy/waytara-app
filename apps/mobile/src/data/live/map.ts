import type { Charge, Entry, Live, Member, PayKey } from "../account";
import type { AutoPay } from "../autopay";
import { clockText, dayName, MIN, whenText, type Booking } from "../booking";
import type { Charger, Facility, Hours, Review } from "../chargers";
import type { Why } from "../ending";
import type { Problem, Report } from "../help";
import type { Limits, Used } from "../limits";
import { rupees } from "../money";
import { carName, MODELS, type Vehicle } from "../vehicles";

// What the server says (apps/charge/src/lib/charge/driver.ts), turned into what the screens show. Only reading and counting, so it can be tested.

export interface WireTaken {
  from: string;
  to: string;
  /** kept free by the site, not booked by a driver */
  block: boolean;
  mine: boolean;
}
export interface WireStatus {
  down: "maintenance" | "out_of_service" | null;
  back: string | null;
  update: string | null;
  taken?: WireTaken | null;
}
/** "done": the charge is over but the car is still plugged in, so nobody else can use it yet. */
export type Availability = "plugged" | "free" | "in_use" | "done" | "yours" | "offline";
export interface WirePlace {
  facilities: string[];
  note: string | null;
  open_from: string | null;
  open_to: string | null;
  weekend?: "same" | "all_day" | "hours" | "closed";
  weekend_from?: string | null;
  weekend_to?: string | null;
  open_now: boolean;
  photos?: string[];
  seller_name: string | null;
  gst_pct: number | null;
  cashback: Record<string, { pct: number; max: number | null }> | null;
}
export interface WireFound {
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
  price_now: number | null;
  /** peak and off-peak prices, and the usual price outside them */
  bands?: { days: "all" | "weekdays" | "weekends"; hours_from: number; hours_to: number; price_per_kwh: number }[] | null;
  price_usual?: number | null;
  busy: boolean;
  distance_km: number | null;
  availability?: Availability;
  status?: WireStatus | null;
  rating?: { avg: number; count: number; stars?: [number, number, number, number, number] } | null;
  free_in_min?: number | null;
  place?: WirePlace | null;
  info?: { code: string | null; plug: string | null; connectors: number; mount: "wall" | "stand" | null } | null;
  private?: boolean;
  registered?: { family: boolean; billing: "free" | "statement"; daily_kwh: number | null; monthly_kwh: number | null; after_limit: "stop" | "pay" } | null;
  bookable?: boolean;
}

const PLUG: Record<string, [string, "AC" | "DC"]> = {
  type2: ["Type 2", "AC"],
  ccs2: ["CCS2", "DC"],
  chademo: ["CHAdeMO", "DC"],
  gbt: ["GB/T", "DC"],
  bharat_ac: ["Bharat AC-001", "AC"],
  bharat_dc: ["Bharat DC-001", "DC"],
  socket_16a: ["16 A socket", "AC"],
};
const FACILITIES: Facility[] = ["restroom", "cafe", "food", "shop", "drinking_water", "rest_area", "wifi", "parking", "air", "cctv", "security", "wheelchair", "play_area", "atm"];
const r1 = (n: number) => Math.round(Number(n) * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const least = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));

/** "09:30" is 9.5 */
const clock = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h + m / 60;
};
/** Hours that go over midnight end the next day: 18 to 26. */
const hours = (from?: string | null, to?: string | null): Hours | undefined => {
  if (!from || !to) return undefined;
  const a = clock(from);
  const b = clock(to);
  return [a, b > a ? b : b + 24];
};

function hoursOf(p: WirePlace | null | undefined): Pick<Charger, "open" | "weekend"> {
  if (!p) return {};
  const open = hours(p.open_from, p.open_to);
  const weekend: Hours | undefined =
    p.weekend === "closed" ? [0, 0] : p.weekend === "all_day" ? (open ? [0, 24] : undefined) : p.weekend === "hours" ? hours(p.weekend_from, p.weekend_to) : undefined;
  return { ...(open ? { open } : {}), ...(weekend ? { weekend } : {}) };
}

/** Nobody else can start from 5 minutes before a taken time. */
const holds = (t: WireTaken | null | undefined, now: number) => !!t && !t.mine && Date.parse(t.from) <= now + 5 * MIN && Date.parse(t.to) > now;

/** "Back tomorrow, 10 am"; nothing once that time has passed. A text the site wrote itself is shown as it is. */
const backText = (iso: string | null, now: number) => {
  if (iso && !/^\d{4}-\d\d-\d\d/.test(iso)) return iso;
  const t = iso ? Date.parse(iso) : NaN;
  if (!(t > now)) return undefined;
  const when = whenText(t, now);
  return `Back ${/^To/.test(when) ? when[0].toLowerCase() + when.slice(1) : `on ${when}`}`;
};

/** Whether it can be used now, and why not. */
export function stateOf(
  a: Availability | undefined,
  s: WireStatus | null | undefined,
  now: number,
  freeIn?: number | null,
  open = true,
): Pick<Charger, "state" | "plugged" | "why" | "freeInMin" | "down" | "back" | "update" | "taken"> {
  const t = s?.taken && Date.parse(s.taken.to) > now ? s.taken : null;
  const taken = t ? { start: Date.parse(t.from), end: Date.parse(t.to), mine: t.mine } : undefined;
  // only a booking later today: one on another day says nothing about now (the booking calendar shows those)
  const ahead = t && !t.mine && !holds(t, now) && dayName(Date.parse(t.from), now) === "Today" ? `${t.block ? "Kept by the site" : "Booked"} from ${clockText(Date.parse(t.from))}` : "";
  const update = [s?.update, open ? "" : "The site is closed at this hour", ahead].filter(Boolean).join(" · ") || undefined;
  const none = { plugged: false, why: undefined, freeInMin: undefined, down: undefined, back: undefined, update, taken };
  if (a === "yours") return { ...none, state: "busy", why: "Your car is charging" };
  if (a === "in_use") return { ...none, state: "busy", freeInMin: freeIn ?? undefined };
  if (a === "done") return { ...none, state: "busy", why: "Charged, car still plugged in" };
  if (a === "offline") {
    if (s?.down) return { ...none, state: "off", down: s.down === "maintenance" ? "maintenance" : "broken", back: backText(s.back, now) };
    if (t && holds(t, now)) return { ...none, state: "busy", why: `${t.block ? "Reserved" : "Booked"} until ${clockText(Date.parse(t.to))}` };
    return { ...none, state: "off", down: "offline" };
  }
  // a car plugged in: free for the one whose car it is; the server may say when it leaves (the sample world does)
  return { ...none, state: "free", plugged: a === "plugged", freeInMin: a === "plugged" ? (freeIn ?? undefined) : undefined };
}

/** A charger from the list. `photos`: the address of the folder with the pictures of the stations. */
export function toCharger(w: WireFound, now: number, photos: string): Charger {
  const p = w.place;
  const full = num(w.price_per_kwh);
  const price = num(w.price_now) ?? full;
  const was = price !== null && full !== null && full > price && num(w.discount_pct) ? full : undefined;
  const r = w.registered;
  const bill = r?.billing === "statement" && !r.family;
  const limits = [r?.daily_kwh ? `${r.daily_kwh} kWh a day` : "", r?.monthly_kwh ? `${r.monthly_kwh} kWh a month` : ""].filter(Boolean).join(", ");
  const day = num(w.free_kwh_day);
  const back = p?.cashback?.[w.id];
  const offers = [
    ...(was && price !== null ? [{ title: `${rupees(r2(was - price))} less on every kWh`, text: `${rupees(price)} instead of ${rupees(was)}, taken off by itself` }] : []),
    ...(w.offer ? [{ title: w.offer, text: "From the site" }] : []),
    ...(day ? [{ title: `${day} kWh free every day`, text: "For every driver. What you charge on top is paid for" }] : []),
    ...(back ? [{ title: `${back.pct}% back`, text: back.max ? `After the charge, at most ${rupees(back.max)}` : "After the charge" }] : []),
  ];
  const plug = w.info?.plug ? PLUG[w.info.plug] : undefined;
  const more = r?.after_limit === "pay";
  const free: Charger["free"] = r
    ? { day: r.daily_kwh, dayUsed: 0, month: r.monthly_kwh, monthUsed: 0, from: r.family ? "family" : "access", ...(bill ? { bill: price ?? 0 } : {}), more }
    : day
      ? { day, dayUsed: 0, month: null, monthUsed: 0, from: "free" }
      : undefined;
  const allowance = !r || bill ? undefined : r.family ? "On your family owner's account" : limits ? `${limits} free${more && price !== null ? `, then ${rupees(price)}/kWh` : ""}` : "Your number is registered here";
  return {
    id: w.id,
    ...(w.bands?.length
      ? { bands: w.bands.map((b) => ({ days: b.days, from: Number(b.hours_from), to: Number(b.hours_to), price: Number(b.price_per_kwh) })).sort((a, b) => a.from - b.from), usualPrice: num(w.price_usual) ?? undefined }
      : {}),
    code: w.info?.code ?? "",
    ...(p?.photos?.length ? { photos: p.photos.map((x) => ({ uri: `${photos}/${x}` })) } : {}),
    siteId: w.site_id,
    site: w.site_name,
    label: w.label,
    area: w.address ?? "",
    lat: num(w.latitude) ?? NaN,
    lng: num(w.longitude) ?? NaN,
    km: num(w.distance_km) ?? Infinity,
    kw: num(w.rated_kw) ?? 0,
    price: price ?? 0,
    ...(price === null ? { noPrice: true } : {}),
    gst: p?.gst_pct ?? null,
    seller: p?.seller_name ?? w.site_name,
    was,
    offer: bill
      ? ["Billed monthly by the site", limits && `up to ${limits}`].filter(Boolean).join(", ")
      : (w.offer ?? (was && price !== null ? `Save ${rupees(r2(was - price))} on every kWh` : day ? `${day} kWh free every day` : undefined)),
    ...(offers.length ? { offers } : {}),
    ...(w.rating ? { rating: w.rating } : {}),
    ...stateOf(w.availability ?? (w.busy ? "in_use" : "free"), w.status, now, w.free_in_min, p?.open_now ?? true),
    current: plug?.[1] ?? "",
    plug: plug?.[0] ?? "",
    connectors: w.info?.connectors ?? 1,
    mount: w.info?.mount === "wall" ? "Wall mount" : w.info?.mount === "stand" ? "Stand" : "",
    bookable: w.bookable === true,
    ...(w.private ? { private: true } : {}),
    ...(allowance ? { allowance } : {}),
    ...(free ? { free } : {}),
    facilities: FACILITIES.filter((f) => p?.facilities.includes(f)),
    ...hoursOf(p),
    ...(p?.note ? { note: p.note } : {}),
  };
}

// ---- one charger, for this driver ------------------------------------------------------------------------------------------------------------

interface WireUse {
  used_today: number;
  used_month: number;
  left_today: number | null;
  left_month: number | null;
}
export interface WireWallet {
  balance: number;
  held: number;
  postpaid_on: boolean;
  postpaid_limit: number;
  mandate: "pending" | "active" | "paused" | "cancelled" | "failed" | null;
  available: number;
  live: boolean | null;
}
interface WireFamilyUse {
  left: number | null;
  extra_left: number;
  in_hours: boolean;
  used_today: number;
  used_week: number;
  used_month: number;
  extra_used: number;
  extra_rupees_left?: number;
}
export type Source = "access" | "free" | "paid" | "wallet" | "family";
export interface WireView {
  driver: { phone: string };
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
  test_mode: boolean;
  access: {
    status: "active" | "stopped";
    daily_kwh: number | null;
    monthly_kwh: number | null;
    billing: "free" | "statement";
    price_per_kwh: number | null;
    after_limit: "stop" | "pay";
    use: WireUse | null;
    ends_at: string | null;
  } | null;
  free: { kwh_day: number; left_today: number } | null;
  price_per_kwh: number | null;
  open: { session_id: string; started_at: string; target_kwh: number | null; kwh: number | null; source: Source; payment_id: string | null; price_per_kwh: number | null; amount_held: number | null } | null;
  unused_payment: { id: string; kwh_bought: number; amount: number } | null;
  wallet: WireWallet | null;
  family: {
    owner_phone: string;
    owner_name: string | null;
    use: WireFamilyUse;
    access: { status: "active" | "stopped"; daily_kwh: number | null; monthly_kwh: number | null; use: WireUse | null } | null;
    wallet: WireWallet | null;
    price_per_kwh: number | null;
  } | null;
  place?: WirePlace | null;
  availability: Availability;
  status?: WireStatus | null;
  kw: number | null;
  kwh_now: number | null;
}

/** Less than this cannot be charged. */
const LEAST = 0.05;

/** The free kWh that count for this driver here now: their own, the family owner's, or those for everybody. Null: none, or all used. */
function freeOf(v: WireView, now: number): Charger["free"] | null {
  const a = v.access;
  if (a?.status === "active" && !(a.ends_at && Date.parse(a.ends_at) <= now)) {
    const left = a.use ? least(a.use.left_today, a.use.left_month) : null;
    if (left === null || left > LEAST)
      return {
        day: a.daily_kwh,
        dayUsed: a.use?.used_today ?? 0,
        month: a.monthly_kwh,
        monthUsed: a.use?.used_month ?? 0,
        left,
        from: "access",
        ...(a.billing === "statement" ? { bill: num(a.price_per_kwh) ?? 0 } : {}),
      };
  }
  const f = v.family;
  if (f?.access?.status === "active" && f.use.in_hours) {
    const own = f.use.left !== null && f.use.left <= LEAST ? f.use.extra_left : f.use.left;
    const left = least(own, f.access.use ? least(f.access.use.left_today, f.access.use.left_month) : null);
    if (left === null || left > LEAST)
      return { day: f.access.daily_kwh, dayUsed: f.access.use?.used_today ?? 0, month: f.access.monthly_kwh, monthUsed: f.access.use?.used_month ?? 0, left, from: "family" };
  }
  if (v.free && v.free.left_today > LEAST)
    return { day: v.free.kwh_day, dayUsed: r2(v.free.kwh_day - v.free.left_today), month: null, monthUsed: 0, left: v.free.left_today, from: "free" };
  return null;
}

/** What the family owner's wallet gives this driver here: rupees, within their limits. */
function familyCan(v: WireView): number {
  const f = v.family;
  // the price with the site's GST: that is what leaves the wallet
  const base = num(f?.price_per_kwh);
  const price = base === null ? null : base * (1 + (num(v.place?.gst_pct) ?? 0) / 100);
  if (!f?.wallet || !price || !f.use.in_hours) return 0;
  const done = f.use.left !== null && f.use.left <= LEAST;
  if (done && f.use.extra_left <= LEAST) return Math.min(f.wallet.available, f.use.extra_rupees_left ?? 0);
  const kwh = done ? f.use.extra_left : f.use.left;
  return r2(kwh === null ? f.wallet.available : Math.min(f.wallet.available, kwh * price));
}

/** The same charger with what this driver has there: free kWh, the price, what is paid already, and why they cannot pay. */
export function withView(c: Charger, v: WireView, now: number): Charger {
  const a = v.access;
  const price = num(v.price_per_kwh);
  const full = num(v.charger.price_per_kwh);
  const paused = !!a && a.status !== "active";
  const free = freeOf(v, now) ?? undefined;
  const can = v.payments_on && price !== null && (v.charger.public ? !paused : !!a && !paused && a.after_limit === "pay");
  const wallet = !!v.wallet && price !== null;
  const family = familyCan(v);
  const noPay =
    can || wallet || family >= 1
      ? undefined
      : paused
        ? "The site has paused your number. Please ask the site."
        : !v.charger.public && !a && !v.family
          ? "This charger is only for numbers that the site has registered."
          : price === null
            ? "The owner has not set a price here yet."
            : a && !free
              ? "What the site gives you is used up for now."
              : "You cannot pay at this charger yet.";
  return {
    ...c,
    ...stateOf(v.availability, v.status, now, c.state === "busy" || c.plugged ? c.freeInMin : undefined, v.place?.open_now ?? true),
    price: price ?? c.price,
    was: price !== null && full !== null && full > price && num(v.charger.discount_pct) ? full : undefined,
    noPrice: price === null,
    test: v.test_mode,
    free: free && { ...free, more: !noPay },
    noPay,
    noWallet: !wallet,
    noUpi: !can,
    family: family >= 1 && v.family ? { name: v.family.owner_name ?? "your family", can: family } : undefined,
    waiting: v.unused_payment ? { payment: v.unused_payment.id, paid: Number(v.unused_payment.amount), kwh: Number(v.unused_payment.kwh_bought) } : undefined,
  };
}

/** A charger that is not in the list, as far as its own page tells. */
export const viewCharger = (v: WireView, now: number, photos: string): Charger =>
  withView(
    toCharger(
      {
        ...v.charger,
        label: v.charger.label ?? "Charger",
        address: null,
        rated_kw: null,
        price_now: v.price_per_kwh,
        busy: false,
        distance_km: null,
        place: v.place,
        availability: v.availability,
        status: v.status,
        private: !v.charger.public,
        bookable: false,
      },
      now,
      photos,
    ),
    v,
    now,
  );

/** How a charge is paid, from where the server says it comes. */
function byOf(s: Source, billed: boolean, forOther: boolean, method: string | null): PayKey {
  if (s === "access") return billed ? "bill" : "free";
  if (s === "free" || s === "family") return s;
  if (s === "wallet") return forOther ? "family" : "wallet";
  return method === "card" || method === "netbanking" ? "card" : "upi";
}

/** The driver's charge that runs at this charger; null: none does. */
export function liveOf(v: WireView, c: Charger, car: Vehicle | undefined): Live | null {
  const o = v.open;
  if (!o) return null;
  const by = byOf(o.source, v.access?.billing === "statement", false, null);
  const price = (o.source === "wallet" ? num(o.price_per_kwh) : by === "bill" ? num(v.access?.price_per_kwh) : num(v.price_per_kwh)) ?? c.price;
  // a charge paid by amount may have no kWh target: what was paid, at this price, is what it buys
  const held = o.source === "wallet" || o.source === "paid" ? num(o.amount_held) : null;
  const target = num(o.target_kwh) ?? (held && price ? Math.round((held / price) * 1000) / 1000 : null);
  return {
    c: { ...c, price, test: v.test_mode },
    car,
    by,
    paid: held ?? (o.source === "wallet" || o.source === "paid" ? r2((target ?? 0) * price) : 0),
    target,
    kwh: num(v.kwh_now) ?? num(o.kwh) ?? 0,
    ends: "paid",
    ...(num(v.kw) ? { kw: Number(v.kw) } : {}),
    ...(v.availability === "offline" ? { lost: true } : {}),
  };
}

// ---- past charges, the wallet ------------------------------------------------------------------------------------------------------------------

export interface WireCharge {
  id: string;
  equipment_id: string;
  charger: string | null;
  site: string;
  started_at: string;
  ended_at: string | null;
  status: string;
  stop_reason: string | null;
  kwh: number | null;
  source: Source;
  payment_id: string | null;
  amount_used: number | null;
  billing: "free" | "statement" | null;
  statement_price: number | null;
  wallet_price: number | null;
  amount_held: number | null;
  kwh_held: number | null;
  on_account_of: string | null;
  gst_pct?: number | null;
  gst_amount?: number | null;
  gstin?: string | null;
  seller_name?: string | null;
  /** the receipt's number as the server keeps it (also on the wallet line "Charge …") */
  receipt_no?: string | null;
  /** for the receipt: the price before an offer and the offer's amount, the battery % at the end, a lost connection,
   *  the car and its plate, the charger's code and the plug */
  list_price?: number | null;
  offer_amount?: number | null;
  soc?: number | null;
  connection_lost?: boolean | null;
  car_name?: string | null;
  plate?: string | null;
  charger_code?: string | null;
  connector_no?: number | null;
}
export interface WirePayment {
  id: string;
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
  paid_at: string | null;
  kwh_delivered: number | null;
  amount_used: number | null;
  refund_amount: number | null;
  refund_status: string | null;
}
export interface WireHistory {
  phone: string;
  charges: WireCharge[];
  payments: WirePayment[];
}
export interface WireReview {
  session_id: string;
  stars: number;
  text: string | null;
}

/** A charger that is known by its names only (it is not in the list any more). */
export const onlyNames = (id: string, site: string | null, label: string | null): Charger => ({
  id,
  code: "",
  site: site ?? "WayTara charger",
  label: label ?? "Charger",
  area: "",
  lat: NaN,
  lng: NaN,
  km: Infinity,
  kw: 0,
  price: 0,
  gst: null,
  state: "off",
  current: "",
  plug: "",
  connectors: 1,
  mount: "",
  bookable: false,
  facilities: [],
});

/** Why it ended. Left out when the charger only says the car was unplugged: a full car looks the same. */
function whyOf(x: WireCharge, target: number | null): Why | undefined {
  if (target && (x.kwh ?? 0) >= target * 0.97) return "paid";
  if (x.stop_reason === "Remote") return "you";
  if (x.stop_reason === "full") return "full";
  if (x.stop_reason === "paid") return "paid";
  if (x.stop_reason === "booking") return "booking";
  if (x.stop_reason === "EVDisconnected") return "unplugged";
  if (x.stop_reason === "nostart") return "nostart";
  if (x.stop_reason === "limit" || x.stop_reason === "EnergyLimitReached") return "limit";
  if (x.stop_reason === "PowerLoss" || x.stop_reason === "Reboot") return "power";
  if (x.stop_reason === "EmergencyStop" || x.stop_reason === "HardReset") return "fault";
  return undefined;
}
const numberOf = (id: string) => id.slice(0, 8).toUpperCase();

export function toCharges(h: WireHistory, list: Charger[], reviews: WireReview[]): Charge[] {
  const done = h.charges
    .filter((x) => x.ended_at)
    .map((x): Charge => {
      const p = h.payments.find((y) => y.id === x.payment_id);
      const billed = x.billing === "statement";
      const price = num(x.source === "wallet" ? x.wallet_price : billed ? x.statement_price : p?.price_per_kwh);
      const kwh = num(x.kwh) ?? 0;
      const test = !!p?.is_test;
      const used = x.source === "wallet" ? num(x.amount_used) : p ? (num(p.amount_used) ?? r2(kwh * (price ?? 0))) : billed ? r2(kwh * (price ?? 0)) : 0;
      const review = reviews.find((r) => r.session_id === x.id);
      const c = list.find((y) => y.id === x.equipment_id) ?? onlyNames(x.equipment_id, x.site, x.charger);
      return {
        id: x.id,
        no: x.receipt_no ?? numberOf(x.id),
        c: { ...c, site: x.site, label: x.charger ?? c.label, price: price ?? c.price },
        kwh,
        by: byOf(x.source, billed, !!x.on_account_of, p?.payment_method ?? null),
        paid: num(p?.amount) ?? num(x.amount_held) ?? 0,
        cost: test ? 0 : (used ?? 0),
        // the refund is written a minute or two later
        back: test || !p ? 0 : (num(p.refund_amount) ?? r2(Math.max(0, Number(p.amount) - (used ?? 0)))),
        start: Date.parse(x.started_at),
        end: Date.parse(x.ended_at!),
        why: whyOf(x, num(p?.kwh_bought) ?? num(x.kwh_held)),
        ...(review ? { stars: review.stars, review: review.text ?? undefined } : {}),
        gst: x.gst_amount && x.gst_pct ? { pct: Number(x.gst_pct), amount: Number(x.gst_amount) } : null,
        seller: x.seller_name ? [x.seller_name, x.gstin && `GSTIN ${x.gstin}`].filter(Boolean).join(", ") : x.site,
        ...(test ? { test } : {}),
        asked: num(p?.kwh_bought) ?? num(x.kwh_held),
        ...(num(x.list_price) && num(x.offer_amount) ? { list: num(x.list_price)!, offerAmt: num(x.offer_amount)! } : {}),
        ...(num(x.soc) !== null ? { soc: num(x.soc)! } : {}),
        ...(x.connection_lost ? { lost: true } : {}),
        ...(x.car_name ? { carText: x.car_name } : {}),
        ...(x.plate ? { plate: x.plate } : {}),
        ...(x.charger_code ? { code: x.charger_code } : {}),
        ...(x.connector_no ? { plug: x.connector_no } : {}),
        ...(x.gst_pct === 0 ? { noGst: true } : {}),
      };
    });
  // paid, but no charge came of it: the whole amount went back
  const none = h.payments
    .filter((p) => p.kind === "charge" && p.paid_at && !p.is_test && !h.charges.some((x) => x.payment_id === p.id) && Number(p.refund_amount) > 0)
    .map((p): Charge => {
      const at = Date.parse(p.paid_at!);
      const c = list.find((y) => y.site === p.site && y.label === p.charger) ?? onlyNames(p.id, p.site, p.charger);
      return { id: p.id, no: numberOf(p.id), c: { ...c, price: num(p.price_per_kwh) ?? 0 }, kwh: 0, by: byOf("paid", false, false, p.payment_method), paid: Number(p.amount), cost: 0, back: Number(p.refund_amount), start: at, end: at, why: "nostart", gst: null };
    });
  return [...done, ...none].sort((a, b) => b.end - a.end);
}

export interface WireEntry {
  id: string;
  kind: "topup" | "charge" | "withdraw" | "adjust" | "cashback";
  amount: number;
  is_test: boolean;
  note: string | null;
  created_at: string;
  by_phone: string | null;
  payment_method: string | null;
  site: string | null;
  /** the wallet's own kind (refund, autopay …), the payment's order id, bank reference and state, the charge */
  raw?: string | null;
  order_id?: string | null;
  utr?: string | null;
  pay_status?: string | null;
  session_id?: string | null;
}
const METHOD: Record<string, string> = { upi: "UPI", card: "Card", netbanking: "Net banking", wallet: "Wallet", autopay: "UPI AutoPay", family: "Family account", free: "Free", monthly_bill: "Monthly bill" };
function entryText(e: WireEntry) {
  if (e.kind === "charge") return e.site ?? "Charge";
  if (e.kind === "withdraw") return "Back to your bank";
  if (e.kind === "cashback") return ["Cashback", e.site].filter(Boolean).join(" from ");
  if (e.is_test) return "Test money";
  return e.note ?? (e.payment_method ? e.payment_method.toUpperCase() : "Paid in");
}
export const toEntry = (e: WireEntry): Entry => ({
  id: e.id,
  kind: e.kind === "charge" ? "charge" : e.kind === "withdraw" ? "out" : e.raw === "refund" ? "refund" : e.raw === "autopay" ? "auto" : "add",
  text: entryText(e),
  at: Date.parse(e.created_at),
  amount: Number(e.amount),
  method: e.payment_method ? (METHOD[e.payment_method] ?? e.payment_method.toUpperCase()) : e.kind === "charge" || e.raw === "refund" ? "Wallet" : undefined,
  order: e.order_id ?? undefined,
  utr: e.utr ?? undefined,
  status: e.pay_status === "failed" || e.pay_status === "cancelled" ? "failed" : e.pay_status === "created" ? "pending" : "paid",
  session: e.session_id ?? undefined,
  site: e.site ?? undefined,
  test: e.is_test || undefined,
});

// ---- the account ---------------------------------------------------------------------------------------------------------------------------------

export interface WireProfile {
  driver: { phone: string; name: string | null; email: string | null; postpaid_on: boolean; postpaid_limit: number };
  limits: { daily_kwh: number | null; weekly_kwh: number | null; monthly_kwh: number | null };
  used: { today: number; week: number; month: number };
  mandate: { status: "pending" | "active" | "refused" | "paused" | "cancelled" | "failed"; max_amount: number; below?: number | null; topup?: number | null; created_at: string } | null;
  collections: { status: string }[];
  wallet: WireWallet;
}
export const limitsOf = (p: WireProfile): Limits => ({ day: num(p.limits.daily_kwh), week: num(p.limits.weekly_kwh), month: num(p.limits.monthly_kwh) });
export const usedIn = (p: WireProfile): Used => ({ day: r1(p.used.today), week: r1(p.used.week), month: r1(p.used.month) });
/** On, off, or refused: the bank paused it, or a payment failed and the wallet is still below zero. */
export function autoOf(p: WireProfile): AutoPay {
  const m = p.mandate;
  if (!m || m.status === "cancelled" || m.status === "failed") return { status: "off", below: 200, topup: 500, app: "upi", since: 0 };
  const status: AutoPay["status"] = m.status === "pending" ? "pending" : m.status === "active" ? "on" : "refused";
  return { status, below: Number(m.below ?? 200), topup: Number(m.topup ?? m.max_amount), app: "upi", since: Date.parse(m.created_at) || 0 };
}

export interface WireMember {
  id: string;
  phone: string;
  name: string | null;
  daily_kwh: number | null;
  weekly_kwh: number | null;
  monthly_kwh: number | null;
  hours_from: string | null;
  hours_to: string | null;
  carry_forward: boolean;
  extra_kwh: number;
  use: WireFamilyUse;
}
/** The ten digits without +91. */
export const ten = (phone: string) => phone.replace(/\D/g, "").slice(-10);
/** 630 is "10:30" */
export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const toMember = (m: WireMember): Member => ({
  id: m.id,
  name: m.name ?? ten(m.phone),
  phone: ten(m.phone),
  day: num(m.daily_kwh),
  week: num(m.weekly_kwh),
  month: num(m.monthly_kwh),
  hours: m.hours_from && m.hours_to ? { from: Math.round(clock(m.hours_from) * 60), to: Math.round(clock(m.hours_to) * 60) } : null,
  carry: m.carry_forward,
  extra: Number(m.extra_kwh),
  extraUsed: Number(m.use.extra_used),
  used: { day: r1(m.use.used_today), week: r1(m.use.used_week), month: r1(m.use.used_month) },
});

export interface WireCar {
  id: string;
  name: string;
  battery_kwh: number | null;
  plate?: string | null;
}
/** A car with what the list knows about it: the battery and how far it goes. */
export function toCar(w: WireCar): Vehicle {
  const car = toModel(w);
  return w.plate ? { ...car, plate: w.plate } : car;
}
function toModel(w: WireCar): Vehicle {
  for (const m of MODELS) {
    if (!w.name.startsWith(m.brand)) continue;
    const v = m.variants.find((x) => carName(x) === w.name) ?? (`${m.brand} ${m.model}` === w.name ? { brand: m.brand, model: m.model } : undefined);
    if (v) return { ...v, id: w.id, ...("kwh" in v || !w.battery_kwh ? {} : { kwh: Number(w.battery_kwh) }) };
  }
  const [brand, ...rest] = w.name.split(" ");
  return { id: w.id, brand: rest.length ? brand : "", model: rest.join(" ") || brand, ...(w.battery_kwh ? { kwh: Number(w.battery_kwh) } : {}) };
}

export interface WireBooking {
  id: string;
  equipment_id: string;
  charger: string | null;
  site: string;
  vehicle_id: string | null;
  car: string | null;
  start_at: string;
  end_at: string;
  state: Booking["state"];
  booked_at?: string | null;
  connector_no?: number | null;
  plate?: string | null;
  why?: Booking["why"] | null;
  session_id?: string | null;
  kwh?: number | null;
}
export const toBooking = (b: WireBooking, list: Charger[], cars: Vehicle[]): Booking => ({
  id: b.id,
  c: list.find((c) => c.id === b.equipment_id) ?? onlyNames(b.equipment_id, b.site, b.charger),
  car: withPlate(cars.find((v) => v.id === b.vehicle_id) ?? toCar({ id: b.vehicle_id ?? "", name: b.car ?? "Your car", battery_kwh: null }), b.plate),
  start: Date.parse(b.start_at),
  end: Date.parse(b.end_at),
  state: b.state,
  bookedAt: b.booked_at ? Date.parse(b.booked_at) : undefined,
  plug: b.connector_no ?? undefined,
  why: b.why ?? undefined,
  charge: b.session_id ?? undefined,
  kwh: b.kwh ?? undefined,
});
const withPlate = (v: Vehicle, plate?: string | null): Vehicle => (v.plate || !plate ? v : { ...v, plate });

export interface WireReport {
  id: string;
  no: number;
  problem: Problem;
  state: Report["state"];
  session_id: string | null;
  created_at: string;
  seen: boolean;
  messages: { me: boolean; text: string; at: string; files?: { url: string; name: string; image: boolean }[] }[];
  rating?: number | null;
}
export const toReport = (r: WireReport): Report => ({
  id: r.id,
  no: String(r.no),
  problem: r.problem,
  state: r.state,
  seen: r.seen,
  charge: r.session_id ?? undefined,
  at: Date.parse(r.created_at),
  messages: r.messages.map((m) => ({ me: m.me, text: m.text, at: Date.parse(m.at), files: m.files?.length ? m.files : undefined })),
  rating: r.rating ?? undefined,
});

export const toReview = (r: { name: string; stars: number; at: string; text: string; reply: string | null }, now: number): Review => ({
  name: r.name,
  stars: r.stars,
  days: Math.max(0, Math.floor((now - Date.parse(r.at)) / 86_400_000)),
  text: r.text,
  ...(r.reply ? { reply: r.reply } : {}),
});
