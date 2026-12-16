// Sample chargers for the design: the app is not connected to the server yet. The same fields as /api/c/find of the web app.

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
  rating?: { avg: number; count: number };
  state: "free" | "busy" | "off";
  freeInMin?: number;
  /** only for registered numbers */
  private?: boolean;
  /** what this number has there */
  allowance?: string;
  /** kWh free for this number: a day, a month, and what is used of them */
  free?: { day: number; dayUsed: number; month: number; monthUsed: number };
  facilities: Facility[];
  hours: string;
  /** the hours it is open, when it is not all day: 10 to 22 */
  open?: [number, number];
  note?: string;
}

export const CHARGERS: Charger[] = [
  { id: "office", code: "1001", site: "WayTara Office", label: "ZEV Point", area: "Mylapore, Chennai", lat: 13.0435, lng: 80.2649, km: 1.6, kw: 7.4, price: 15, was: 18, offer: "Save ₹3 on every kWh", rating: { avg: 4.6, count: 38 }, state: "free", facilities: ["restroom", "cafe", "shop", "food"], hours: "Open all day", note: "Ground floor parking, next to the gate" },
  { id: "hub", code: "1002", site: "WayTara Hub", label: "DC Fast 1", area: "Thoraipakkam, Chennai", lat: 13.0312, lng: 80.2739, km: 2.1, kw: 30, price: 16.2, was: 18, offer: "10% off before 10 am", rating: { avg: 4.4, count: 21 }, state: "free", facilities: ["restroom", "cafe", "wifi", "parking"], hours: "Open all day" },
  { id: "home", code: "1003", site: "Green Park Residency", label: "Bay A", area: "Block C basement, Adyar", lat: 13.0502, lng: 80.2561, km: 2.4, kw: 7.4, price: 12, state: "free", private: true, allowance: "10 kWh a day free, then ₹12/kWh", free: { day: 10, dayUsed: 2.5, month: 100, monthUsed: 42 }, facilities: ["parking"], hours: "Open all day" },
  { id: "mall", code: "1004", site: "Phoenix Mall", label: "Bay 1", area: "Level P2, Velachery", lat: 13.0551, lng: 80.2748, km: 3.8, kw: 11, price: 16, state: "busy", freeInMin: 25, facilities: ["restroom", "food", "shop", "parking"], hours: "10 am to 10 pm", open: [10, 22] },
  { id: "lake", code: "1005", site: "Lake View Hotel", label: "Guest bay", area: "Nungambakkam, Chennai", lat: 13.0589, lng: 80.2492, km: 4.3, kw: 7.4, price: 17, rating: { avg: 4.1, count: 9 }, state: "off", facilities: ["restroom", "cafe", "wifi", "parking"], hours: "Open all day" },
];

export { rupees } from "./money";
export const kmText = (km: number) => (km < 0.95 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : km < 100 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString("en-IN")} km`);
export const stateText = (c: Charger) => (c.state === "off" ? "Offline" : c.state === "busy" ? (c.freeInMin ? `Free in ${c.freeInMin} min` : "In use") : "Available");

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
