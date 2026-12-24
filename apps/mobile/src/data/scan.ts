import { CHARGERS, type Charger } from "./chargers";

// Two kinds of codes lead here. On a charger: https://charge.waytaraenergy.com/c/<charger>, with a number under it for typing. For a whole site, from
// the customer dashboard: https://charge.waytaraenergy.com/s/<site>, which shows every charger there.

export type Scanned =
  | { kind: "charger"; c: Charger }
  | { kind: "site"; list: Charger[] }
  | { kind: "unknown" }
  | { kind: "other" }
  | /** it may be one that only registered numbers see */ { kind: "signin" }
  | /** a private charger this number is not on the list of */ { kind: "private"; id: string };

/** A private charger this driver may not use: just enough to say so and to ask the owner. */
export type PrivateCharger = {
  id: string;
  name: string;
  site: string;
  area: string;
  current: "ac" | "dc";
  kw: number;
  price: number;
  /** where the place is, for the map; null when not known */
  lat: number | null;
  lng: number | null;
  /** asked already, waiting for the owner */
  asked: { id: string; kwh: number; amount: number | null; at: number } | null;
  /** the last request of the past two hours: the owner said no, or did not answer within 30 minutes */
  last: "declined" | "expired" | null;
};

/** A request for access that waits for the owner, for the pill on the map (like a booking). */
export type MyAsk = { id: string; chargerId: string; site: string; kwh: number; amount: number | null; at: number };

/** A request runs out when the owner has not answered in this time (the server does it: supabase/migrations/…_ask_expiry.sql). */
export const ASK_MINUTES = 30;

const CODE = /^https:\/\/charge\.waytaraenergy\.com\/([cs])\/([\w-]+)\/?(?:[?#].*)?$/i;
const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

/** The chargers of the same site as this one. */
export const siteOf = (c: Charger, list = CHARGERS) => list.filter((x) => x.site === c.site);

/** Where a scanned code or a typed number points to; null: it is not one of ours. */
export function readCode(text: string): { site: boolean; key: string } | null {
  const t = text.trim();
  const [, way, id] = CODE.exec(t) ?? [];
  const typed = t.replace(/\s/g, "");
  return id ? { site: way.toLowerCase() === "s", key: id } : /^\d{4,8}$/.test(typed) ? { site: false, key: typed } : null;
}

/** What it stands for among the sample chargers: a charger, a site, a WayTara code that is not known, or something else altogether. */
export function readScan(text: string, list = CHARGERS): Scanned {
  const code = readCode(text);
  if (!code) return { kind: "other" };
  const { key, site } = code;
  // design only: the app has sample chargers, so a real code from the dashboard (they have long ids) stands for the first sample site
  const c = list.find((x) => x.id === key || x.code === key) ?? (UUID.test(key) ? list[0] : undefined);
  if (!c) return { kind: "unknown" };
  return site ? { kind: "site", list: siteOf(c, list) } : { kind: "charger", c };
}

export const SCAN_TEXT = { unknown: "We do not know this charger. Check the number, or choose the charger on the map.", other: "This is not a WayTara code. Look for the sticker on the charger.", signin: "Sign in first. Then we look if your number can charge here.", none: "No QR code found in that picture. Try one where the code is bigger." } as const;
