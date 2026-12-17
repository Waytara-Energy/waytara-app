import { CHARGERS, type Charger } from "./chargers";

// Two kinds of codes lead here. On a charger: https://charge.waytaraenergy.com/c/<charger>, with a number under it for typing. For a whole site, from
// the customer dashboard: https://charge.waytaraenergy.com/s/<site>, which shows every charger there.

export type Scanned = { kind: "charger"; c: Charger } | { kind: "site"; list: Charger[] } | { kind: "unknown" } | { kind: "other" };

const CODE = /^https:\/\/charge\.waytaraenergy\.com\/([cs])\/([\w-]+)\/?(?:[?#].*)?$/i;
const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

/** The chargers of the same site as this one. */
export const siteOf = (c: Charger, list = CHARGERS) => list.filter((x) => x.site === c.site);

/** What a scanned code or a typed number stands for: a charger, a site, a WayTara code that is not known, or something else altogether. */
export function readScan(text: string, list = CHARGERS): Scanned {
  const t = text.trim();
  const [, way, id] = CODE.exec(t) ?? [];
  const key = id ?? (/^\d{4,8}$/.test(t.replace(/\s/g, "")) ? t.replace(/\s/g, "") : null);
  if (!key) return { kind: "other" };
  // design only: the app has sample chargers, so a real code from the dashboard (they have long ids) stands for the first sample site
  const c = list.find((x) => x.id === key || x.code === key) ?? (UUID.test(key) ? list[0] : undefined);
  if (!c) return { kind: "unknown" };
  return way?.toLowerCase() === "s" ? { kind: "site", list: siteOf(c, list) } : { kind: "charger", c };
}

export const SCAN_TEXT = { unknown: "We do not know this charger. Check the number, or choose the charger on the map.", other: "This is not a WayTara code. Look for the sticker on the charger.", none: "No QR code found in that picture. Try one where the code is bigger." } as const;
