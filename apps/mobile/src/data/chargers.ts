// A charger as the screens show it, and sample ones for the design. The live ones come from the server (data/live).
import { gstPct } from "./money";

/** Why a charger cannot be used: it does not answer, someone works on it, or it is broken. The owner sets the last two. */
export type Down = "offline" | "maintenance" | "broken";
/** 9.5 is 9:30 am. [0, 24] is all day, [0, 0] is closed. */
export type Hours = [from: number, to: number];
export interface Review {
  name: string;
  stars: number;
  days: number;
  text: string;
  /** what the site answered */
  reply?: string;
}
export type Facility = "restroom" | "cafe" | "shop" | "food" | "wifi" | "parking" | "drinking_water" | "rest_area" | "air" | "cctv" | "security" | "wheelchair" | "play_area" | "atm";
/** Where the free kWh come from: the site registered this number, gives some to everybody, or the family owner shares theirs. */
export type FreeFrom = "access" | "free" | "family";
export interface Charger {
  id: string;
  /** the number under the QR code on the charger */
  code: string;
  /** pictures of the station, the best one first: require("../../assets/stations/...") or an address */
  photos?: (number | { uri: string })[];
  /** the number of the site, when it comes from the server */
  siteId?: string;
  site: string;
  label: string;
  area: string;
  lat: number;
  lng: number;
  km: number;
  kw: number;
  price: number;
  /** the owner has set no price: nobody can pay here */
  noPrice?: boolean;
  /** peak and off-peak prices (₹/kWh before GST) and the usual price outside them; `price` is the one of this moment */
  bands?: { days: "all" | "weekdays" | "weekends"; from: number; to: number; price: number }[];
  usualPrice?: number;
  /** the GST added to the price (₹/kWh is before tax), in %; null: the seller charges none. Not given: 18 */
  gst?: number | null;
  /** who sells the energy, for the receipt */
  seller?: string;
  /** test mode: charging works, no money is taken */
  test?: boolean;
  /** the price before the discount */
  was?: number;
  offer?: string;
  /** count: how many gave 5, 4, 3, 2 and 1 stars */
  rating?: { avg: number; count: number; stars?: [number, number, number, number, number] };
  reviews?: Review[];
  state: "free" | "busy" | "off";
  /** free, with a car plugged in: perhaps the driver's own */
  plugged?: boolean;
  /** in place of "In use" or "Offline": "Booked", "Reserved" */
  why?: string;
  freeInMin?: number;
  /** with state "off" */
  down?: Down;
  /** when it works again, if the owner wrote it */
  back?: string;
  /** "" while it is not known */
  current: "AC" | "DC" | "";
  plug: string;
  connectors: number;
  mount: "Wall mount" | "Stand" | "";
  /** the owner lets drivers book it. Not given: yes */
  bookable?: boolean;
  /** something to know before driving there, in a few words */
  update?: string;
  offers?: { title: string; text: string }[];
  /** the next time that is taken there: somebody's booking, or the site keeps it for itself */
  taken?: { start: number; end: number; mine: boolean };
  /** why this driver cannot pay here, in a sentence */
  noPay?: string;
  /** the own wallet cannot be used here */
  noWallet?: boolean;
  /** only a wallet can: no UPI and no card */
  noUpi?: boolean;
  /** the wallet of the family owner, and the rupees this driver may use of it here */
  family?: { name: string; can: number };
  /** paid before, not used yet */
  waiting?: { payment: string; paid: number; kwh: number };
  /** only for registered numbers */
  private?: boolean;
  /** what this number has there */
  allowance?: string;
  /** kWh free for this number (or billed by the site once a month, at `bill` ₹/kWh): a day, a month, and what is used of them. null: no limit */
  free?: { day: number | null; dayUsed: number; month: number | null; monthUsed: number; from?: FreeFrom; bill?: number; /** what is left when it is not just the sum of these: kept from other days, or a smaller limit of the family */ left?: number | null; /** more can be paid for; not given: yes */ more?: boolean };
  facilities: Facility[];
  /** the hours it is open, when it is not all day: 10 to 22 */
  open?: Hours;
  /** the same for Saturday and Sunday, when they are different */
  weekend?: Hours;
  note?: string;
}

export const CHARGERS: Charger[] = [
  {
    id: "office", code: "1001", site: "WayTara Office", label: "ZEV Point", area: "Mylapore, Chennai", lat: 13.0435, lng: 80.2649, km: 1.6, kw: 7.4, price: 15, was: 18, offer: "Save ₹3 on every kWh",
    rating: { avg: 4.6, count: 38, stars: [27, 8, 2, 1, 0] },
    reviews: [
      { name: "Karthik", stars: 5, days: 3, text: "Easy to find and it started at the first try." },
      { name: "Meena", stars: 5, days: 9, text: "Clean parking, coffee next door while the car charges." },
      { name: "Rahul", stars: 4, days: 16, text: "Good charger. The bay is a bit narrow for a big SUV." },
    ],
    offers: [
      { title: "₹3 less on every kWh", text: "₹15 instead of ₹18, until 31 December" },
      { title: "10% back in your wallet", text: "When you charge between 10 pm and 6 am" },
    ],
    state: "free", current: "AC", plug: "Type 2", connectors: 1, mount: "Wall mount", facilities: ["restroom", "cafe", "shop", "food"], note: "Ground floor parking, next to the gate",
  },
  {
    id: "hub", code: "1002", site: "WayTara Hub", label: "DC Fast 1", area: "Thoraipakkam, Chennai", lat: 13.0312, lng: 80.2739, km: 2.1, kw: 30, price: 16.2, was: 18, offer: "10% off before 10 am",
    bands: [{ days: "weekdays", from: 1080, to: 1320, price: 21 }, { days: "all", from: 1380, to: 360, price: 14 }], usualPrice: 18,
    rating: { avg: 4.4, count: 21, stars: [12, 7, 1, 1, 0] },
    reviews: [
      { name: "Divya", stars: 5, days: 2, text: "Fast, and the app showed the right price." },
      { name: "Sanjay", stars: 4, days: 12, text: "Works well. Can be busy in the evening." },
    ],
    offers: [{ title: "10% off before 10 am", text: "Every day, taken off by itself" }],
    state: "free", current: "DC", plug: "CCS2", connectors: 2, mount: "Stand", update: "One of two connectors in use", facilities: ["restroom", "cafe", "wifi", "parking"],
  },
  { id: "home", code: "1003", site: "Green Park Residency", label: "Bay A", area: "Block C basement, Adyar", lat: 13.0502, lng: 80.2561, km: 2.4, kw: 7.4, price: 12, state: "free", current: "AC", plug: "Type 2", connectors: 1, mount: "Wall mount", private: true, allowance: "10 kWh a day free, then ₹12/kWh", free: { day: 10, dayUsed: 2.5, month: 100, monthUsed: 42 }, facilities: ["parking"] },
  { id: "mall", code: "1004", site: "Phoenix Mall", label: "Bay 1", area: "Level P2, Velachery", lat: 13.0551, lng: 80.2748, km: 3.8, kw: 11, price: 16, state: "busy", freeInMin: 25, current: "AC", plug: "Type 2", connectors: 2, mount: "Stand", update: "Parking costs ₹40 an hour", facilities: ["restroom", "food", "shop", "parking"], open: [10, 22], weekend: [9, 23] },
  {
    id: "lake", code: "1005", site: "Lake View Hotel", label: "Guest bay", area: "Nungambakkam, Chennai", lat: 13.0589, lng: 80.2492, km: 4.3, kw: 7.4, price: 17,
    rating: { avg: 4.1, count: 9, stars: [4, 3, 1, 1, 0] },
    reviews: [{ name: "Farhan", stars: 4, days: 20, text: "Friendly staff, they move the cones for you." }],
    state: "off", down: "offline", current: "AC", plug: "Type 2", connectors: 1, mount: "Wall mount", facilities: ["restroom", "cafe", "wifi", "parking"],
  },
  { id: "office2", code: "1006", site: "WayTara Office", label: "Bay 2", area: "Mylapore, Chennai", lat: 13.0446, lng: 80.2661, km: 4.8, kw: 3.3, price: 15, state: "off", down: "maintenance", back: "Back on Saturday, 10 am", current: "AC", plug: "16 A socket", connectors: 1, mount: "Wall mount", facilities: ["restroom", "cafe", "shop", "food"] },
  { id: "mart", code: "1007", site: "Fresh Mart", label: "Front row", area: "T. Nagar, Chennai", lat: 13.0398, lng: 80.2534, km: 5.2, kw: 22, price: 18, state: "off", down: "broken", back: "The owner knows about it", current: "AC", plug: "Type 2", connectors: 1, mount: "Stand", facilities: ["shop", "parking"], open: [8, 22] },
];

export { rupees } from "./money";
/** The kWh left of the free ones; null: as many as the car takes. */
export function freeLeft(f: NonNullable<Charger["free"]>): number | null {
  if (f.left !== undefined) return f.left;
  const left = [f.day === null ? null : f.day - f.dayUsed, f.month === null ? null : f.month - f.monthUsed].filter((x) => x !== null);
  return left.length ? Math.max(0, Math.round(Math.min(...left) * 10) / 10) : null;
}
/** The small line under a site's name: "ZEV Point, Mylapore". */
export const placeText = (c: Charger) => [c.label, c.area].filter(Boolean).join(", ");
export const kmText = (km: number) => (!Number.isFinite(km) ? "" : km < 0.95 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : km < 100 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString("en-IN")} km`);
const DOWN: Record<Down, string> = { offline: "Offline", maintenance: "Under maintenance", broken: "Offline" };
const rankOf = (c: Charger) => (c.state === "free" && !c.plugged ? 0 : c.state !== "off" ? 1 : c.down === "maintenance" ? 2 : 3);
/** The order of a place's chargers: free ones first and the most powerful of them first, then the rest the same way, offline last. */
export const byUse = (a: Charger, b: Charger) => rankOf(a) - rankOf(b) || (b.kw ?? 0) - (a.kw ?? 0);
/** The charger to show first at the place nearest to `i`: all chargers of a place share one pin, so the nearest one is just any of them. */
export const bestAt = (list: Charger[], i: number) => {
  const k = list[i].siteId ?? list[i].site;
  return list.filter((c) => (c.siteId ?? c.site) === k).sort(byUse)[0];
};

/** "1 min", "25 min", "1 hr 5 min", "2 hrs" */
export const waitText = (m: number) => {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return `${h} ${h === 1 ? "hr" : "hrs"}${r ? ` ${r} min` : ""}`;
};
export const stateText = (c: Charger) => (c.state === "off" ? (c.why ?? DOWN[c.down ?? "offline"]) : c.freeInMin && (c.state === "busy" || c.plugged) ? `Free in ${waitText(c.freeInMin)}` : c.state === "busy" ? (c.why ?? "In use") : c.plugged ? "Car plugged in" : "Available");

/** What a kWh costs the driver: the price before tax, with the site's GST. Not rounded, for working out kWh from an amount. */
export const payPrice = (c: Pick<Charger, "price" | "gst">) => c.price * (1 + gstPct(c.gst) / 100);

/** kWh for an amount at a price, rounded down to one decimal so the driver is never promised more than they get. */
export const kwhFor = (amount: number, price: number) => Math.floor((amount / price) * 100 + 1e-9) / 100;

/** The amount after a key of the keypad: whole rupees and up to two decimals, at most ₹10,000. */
export function typeKey(now: string, key: string): string {
  if (key === "del") return now.slice(0, -1);
  if (key === ".") return now.includes(".") ? now : `${now || "0"}.`;
  const next = now === "0" ? key : now + key;
  if (/\.\d{3}$/.test(next) || Number(next) > 10_000) return now;
  return next;
}

export type Filter = "free" | "dc" | "ac" | "ccs2" | "type2" | "socket" | "offers" | "open";
// what drivers look for: free now, fast (DC) or slow (AC), the plug their car takes, a lower price, open at this hour
export const FILTERS: [Filter, string][] = [
  ["free", "Available"],
  ["dc", "DC fast"],
  ["ac", "AC"],
  ["ccs2", "CCS2"],
  ["type2", "Type 2"],
  ["socket", "Socket"],
  ["offers", "Offers"],
  ["open", "Open now"],
];

/** Open at this moment, by the opening hours (no hours: all day). */
const openNow = (c: Charger, now = new Date()) => {
  const h = hoursOn(c, now.getDay());
  if (!h) return true;
  const t = now.getHours() + now.getMinutes() / 60;
  return h[0] === h[1] ? false : h[0] < h[1] ? t >= h[0] && t < h[1] : t >= h[0] || t < h[1];
};
const fits = (c: Charger, f: Filter) => {
  const plug = (c.plug ?? "").toLowerCase();
  switch (f) {
    case "free":
      return c.state === "free";
    case "dc":
      return c.current === "DC";
    case "ac":
      return c.current === "AC";
    case "ccs2":
      return plug.includes("ccs");
    case "type2":
      return plug.includes("type 2");
    case "socket":
      return plug.includes("socket");
    case "offers":
      return !!c.offer;
    case "open":
      return openNow(c);
  }
};

/** Every word typed has to be in the site, the charger or the area; all chosen filters have to fit. Nearest first. */
export function findChargers(q: string, on: Filter[], list = CHARGERS, km = (c: Charger) => c.km): Charger[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list
    .filter((c) => words.every((w) => `${c.site} ${c.label} ${c.area}`.toLowerCase().includes(w)))
    .filter((c) => on.every((f) => fits(c, f)))
    .sort((a, b) => km(a) - km(b));
}

/** "1 Type 2 connector", "2 CCS2 connectors" */
export const plugText = (c: Charger) => (!c.plug || /socket/.test(c.plug) ? c.plug : `${c.connectors} ${c.plug} ${c.connectors === 1 ? "connector" : "connectors"}`);

/** The opening hours on a day of the week (0 is Sunday); null: all day. */
export const hoursOn = (c: Charger, weekday: number): Hours | null => (weekday % 6 === 0 ? c.weekend : undefined) ?? c.open ?? null;
const hour = (h: number) => `${Math.floor(h) % 12 || 12}${h % 1 ? `:${String(Math.round((h % 1) * 60)).padStart(2, "0")}` : ""} ${h % 24 < 12 ? "am" : "pm"}`;
export const hoursText = (c: Charger, weekday: number) => {
  const h = hoursOn(c, weekday);
  return !h || (h[0] === 0 && h[1] === 24) ? "Open all day" : h[0] === h[1] ? "Closed" : `${hour(h[0])} to ${hour(h[1])}`;
};
