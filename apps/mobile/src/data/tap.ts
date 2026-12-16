import type { Charger } from "./chargers";
import { rupees } from "./money";

// Charging by holding the phone to the charger. The tag on a charger holds https://charge.waytaraenergy.com/c/<charger>?via=tap, which opens the
// app; what happens then was chosen before, on this phone. A tag or a link can be copied, so the address alone never moves money: the server only
// starts a charger a car is plugged into, and only near the phone.

export type TapStart = "unlock" | "press" | "once";
export interface TapSet {
  on: boolean;
  how: "amount" | "units" | "full";
  amount: number;
  units: number;
  /** "until the car is full" needs a limit: this much is set aside in the wallet */
  most: number;
  start: TapStart;
}
export const TAP_OFF: TapSet = { on: false, how: "amount", amount: 200, units: 10, most: 1000, start: "unlock" };
export const TAP_RANGE = { amount: [10, 10_000], units: [1, 200], most: [100, 10_000] } as const;
export const TAP_CHIPS = { amount: [100, 200, 500, 1000], units: [5, 10, 20, 30], most: [500, 1000, 2000] } as const;
export type TapNumber = keyof typeof TAP_RANGE;
export const TAP_FIELD: Record<TapSet["how"], TapNumber> = { amount: "amount", units: "units", full: "most" };
/** Seconds to stop a charge that starts by itself. */
export const TAP_WAIT = 5;

/** What was typed, when it is a whole number in the range. */
export function readTap(k: TapNumber, text: string): number | null {
  const n = Number(text);
  return /^\d+$/.test(text) && n >= TAP_RANGE[k][0] && n <= TAP_RANGE[k][1] ? n : null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What a tap pays for at this charger: the free kWh of a site first, otherwise from the wallet. "Until full" takes what can be spent, if that is worth it. */
export function tapJob(t: TapSet, c: Charger, can: number): { by: "wallet" | "free"; paid: number; kwh: number } {
  const free = c.free ? round2(Math.min(c.free.day - c.free.dayUsed, c.free.month - c.free.monthUsed)) : 0;
  if (free >= 0.5) return { by: "free", paid: 0, kwh: t.how === "units" ? Math.min(free, t.units) : free };
  if (t.how === "units") return { by: "wallet", paid: round2(t.units * c.price), kwh: t.units };
  const paid = t.how === "full" ? (can >= TAP_RANGE.most[0] ? Math.min(t.most, can) : t.most) : t.amount;
  return { by: "wallet", paid, kwh: paid / c.price };
}

export const tapText = (t: TapSet) => (t.how === "units" ? `${t.units} kWh` : t.how === "full" ? `Until full, at most ${rupees(t.most)}` : rupees(t.amount));
