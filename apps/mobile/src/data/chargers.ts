// Sample chargers for the design: the app is not connected to the server yet. The same fields as /api/c/find of the web app.

/** Why a charger cannot be used: it does not answer, someone works on it, or it is broken. The owner sets the last two. */
export type Down = "offline" | "maintenance" | "broken";
export type Hours = [from: number, to: number];
export interface Review {
  name: string;
  stars: number;
  days: number;
  text: string;
}
export type Facility = "restroom" | "cafe" | "shop" | "food" | "wifi" | "parking";
export interface Charger {
  id: string;
  /** the number under the QR code on the charger */
  code: string;
  /** pictures of the station, the best one first: require("../../assets/stations/...") */
  photos?: number[];
  site: string;
  label: string;
  area: string;
  lat: number;
  lng: number;
  km: number;
  kw: number;
  price: number;
  /** the price before the discount */
  was?: number;
  offer?: string;
  /** count: how many gave 5, 4, 3, 2 and 1 stars */
  rating?: { avg: number; count: number; stars: [number, number, number, number, number] };
  reviews?: Review[];
  state: "free" | "busy" | "off";
  freeInMin?: number;
  /** with state "off" */
  down?: Down;
  /** when it works again, if the owner wrote it */
  back?: string;
  current: "AC" | "DC";
  plug: string;
  connectors: number;
  mount: "Wall mount" | "Stand";
  /** something to know before driving there, in a few words */
  update?: string;
  offers?: { title: string; text: string }[];
  /** only for registered numbers */
  private?: boolean;
  /** what this number has there */
  allowance?: string;
  /** kWh free for this number: a day, a month, and what is used of them */
  free?: { day: number; dayUsed: number; month: number; monthUsed: number };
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
export const kmText = (km: number) => (km < 0.95 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : km < 100 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString("en-IN")} km`);
const DOWN: Record<Down, string> = { offline: "Offline", maintenance: "Under maintenance", broken: "Out of service" };
export const stateText = (c: Charger) => (c.state === "off" ? DOWN[c.down ?? "offline"] : c.state === "busy" ? (c.freeInMin ? `Free in ${c.freeInMin} min` : "In use") : "Available");

/** kWh for an amount at a price, rounded down to one decimal so the driver is never promised more than they get. */
export const kwhFor = (amount: number, price: number) => Math.floor((amount / price) * 10 + 1e-9) / 10;

/** The amount after a key of the keypad: whole rupees and up to two decimals, at most ₹10,000. */
export function typeKey(now: string, key: string): string {
  if (key === "del") return now.slice(0, -1);
  if (key === ".") return now.includes(".") ? now : `${now || "0"}.`;
  const next = now === "0" ? key : now + key;
  if (/\.\d{3}$/.test(next) || Number(next) > 10_000) return now;
  return next;
}

export type Filter = "free" | "fast" | "offers" | "mine";
export const FILTERS: [Filter, string][] = [
  ["free", "Available"],
  ["fast", "Fast (22 kW+)"],
  ["offers", "Offers"],
  ["mine", "Private"],
];

/** Every word typed has to be in the site, the charger or the area; all chosen filters have to fit. Nearest first. */
export function findChargers(q: string, on: Filter[], list = CHARGERS, km = (c: Charger) => c.km): Charger[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list
    .filter((c) => words.every((w) => `${c.site} ${c.label} ${c.area}`.toLowerCase().includes(w)))
    .filter((c) => on.every((f) => (f === "free" ? c.state === "free" : f === "fast" ? c.kw >= 22 : f === "offers" ? !!c.offer : !!c.private)))
    .sort((a, b) => km(a) - km(b));
}

/** "1 Type 2 connector", "2 CCS2 connectors" */
export const plugText = (c: Charger) => (/socket/.test(c.plug) ? c.plug : `${c.connectors} ${c.plug} ${c.connectors === 1 ? "connector" : "connectors"}`);

/** The opening hours on a day of the week (0 is Sunday); null: all day. */
export const hoursOn = (c: Charger, weekday: number): Hours | null => (weekday % 6 === 0 ? c.weekend : undefined) ?? c.open ?? null;
const hour = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? "am" : "pm"}`;
export const hoursText = (c: Charger, weekday: number) => {
  const h = hoursOn(c, weekday);
  return h ? `${hour(h[0])} to ${hour(h[1])}` : "Open all day";
};
