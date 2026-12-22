import { CAR_PICTURES, type CarPicture } from "./car-pictures";

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const KEYS = CAR_PICTURES.map((p) => ({ p, k: plain(p.brand + p.model) })).sort((a, b) => b.k.length - a.k.length);

/** The picture of a car, from its brand and model or its full name ("Tata Nexon EV Creative 45"); the longest match wins (EQS SUV, not EQS). */
export function carPicture(v: { brand?: string; model?: string } | string | null | undefined): CarPicture | null {
  if (!v) return null;
  const name = plain(typeof v === "string" ? v : `${v.brand ?? ""} ${v.model ?? ""}`);
  return name ? (KEYS.find((x) => name.startsWith(x.k))?.p ?? null) : null;
}
