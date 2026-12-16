import { CHARGERS, type Charger } from "./chargers";

// The sticker on a charger: a QR code that holds https://charge.waytaraenergy.com/c/<charger>, and a number under it for typing.

export type Scanned = { kind: "charger"; c: Charger } | { kind: "unknown" } | { kind: "other" };

/** What a scanned code or a typed number stands for: a charger, a WayTara code that is not known, or something else altogether. */
export function readScan(text: string, list = CHARGERS): Scanned {
  const t = text.trim();
  const key = /^https:\/\/charge\.waytaraenergy\.com\/c\/([\w-]+)\/?(?:[?#].*)?$/i.exec(t)?.[1] ?? (/^\d{4,8}$/.test(t.replace(/\s/g, "")) ? t.replace(/\s/g, "") : null);
  if (!key) return { kind: "other" };
  const c = list.find((x) => x.id === key || x.code === key);
  return c ? { kind: "charger", c } : { kind: "unknown" };
}

export const SCAN_TEXT = { unknown: "We do not know this charger. Check the number, or choose the charger on the map.", other: "This is not a WayTara code. Look for the sticker on the charger." } as const;
