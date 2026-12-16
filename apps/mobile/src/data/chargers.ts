// Sample chargers for the design: the app is not connected to the server yet. The same fields as /api/c/find of the web app.

export type Facility = "restroom" | "cafe" | "shop" | "food" | "wifi" | "parking";
export interface Charger {
  id: string;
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
  facilities: Facility[];
  hours: string;
  note?: string;
}

export const CHARGERS: Charger[] = [
  { id: "office", site: "WayTara Office", label: "ZEV Point", area: "Mylapore, Chennai", lat: 13.0435, lng: 80.2649, km: 1.6, kw: 7.4, price: 15, was: 18, offer: "Save ₹3 on every kWh", rating: { avg: 4.6, count: 38 }, state: "free", facilities: ["restroom", "cafe", "shop", "food"], hours: "Open all day", note: "Ground floor parking, next to the gate" },
  { id: "hub", site: "WayTara Hub", label: "DC Fast 1", area: "Thoraipakkam, Chennai", lat: 13.0312, lng: 80.2739, km: 2.1, kw: 30, price: 16.2, was: 18, offer: "10% off before 10 am", rating: { avg: 4.4, count: 21 }, state: "free", facilities: ["restroom", "cafe", "wifi", "parking"], hours: "Open all day" },
  { id: "home", site: "Green Park Residency", label: "Bay A", area: "Block C basement, Adyar", lat: 13.0502, lng: 80.2561, km: 2.4, kw: 7.4, price: 12, state: "free", private: true, allowance: "10 kWh a day free, then ₹12/kWh", facilities: ["parking"], hours: "Open all day" },
  { id: "mall", site: "Phoenix Mall", label: "Bay 1", area: "Level P2, Velachery", lat: 13.0551, lng: 80.2748, km: 3.8, kw: 11, price: 16, state: "busy", freeInMin: 25, facilities: ["restroom", "food", "shop", "parking"], hours: "10 am to 10 pm" },
];

export const rupees = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;
export const kmText = (km: number) => `${km.toFixed(1)} km`;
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
