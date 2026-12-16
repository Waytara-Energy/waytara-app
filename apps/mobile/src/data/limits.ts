// A driver's own limits, and the limits of the people who charge on their account: kWh in a day, a week (from Monday) and a month.

export interface Limits {
  day: number | null;
  week: number | null;
  month: number | null;
}
export const NO_LIMITS: Limits = { day: null, week: null, month: null };
export type Used = Record<keyof Limits, number>;
export const LIMIT_NAME: [keyof Limits, string, string][] = [
  ["day", "A day", "Today"],
  ["week", "A week", "This week"],
  ["month", "A month", "This month"],
];

const round1 = (n: number) => Math.round(n * 10) / 10;

/** What was charged and paid for since midnight, Monday and the first of the month. Free kWh have their own limits at the site. */
export function usedOf(charges: { end: number; kwh: number; by: string }[], now: number): Used {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const day = d.getTime();
  const m = new Date(d);
  m.setDate(1);
  const w = new Date(d);
  w.setDate(w.getDate() - ((w.getDay() + 6) % 7));
  const since = (t: number) => round1(charges.filter((c) => c.by !== "free" && c.end >= t).reduce((s, c) => s + c.kwh, 0));
  return { day: since(day), week: since(w.getTime()), month: since(m.getTime()) };
}

/** The kWh left under all limits together, or null without any. */
export function leftOf(l: Limits, used: Used): number | null {
  const left = LIMIT_NAME.flatMap(([k]) => (l[k] === null ? [] : [Math.max(0, round1(l[k] - used[k]))]));
  return left.length ? Math.min(...left) : null;
}

/** "10 kWh a day, 100 a month", or that there is none. */
export function limitsText(l: Limits): string {
  const parts = LIMIT_NAME.flatMap(([k, name]) => (l[k] === null ? [] : [`${l[k]} kWh ${name.toLowerCase()}`]));
  return parts.join(", ") || "No limit";
}

/** What is typed into a limit: empty is no limit, otherwise a number above 0. `undefined` when it is neither. */
export function readLimit(text: string): number | null | undefined {
  const t = text.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 && n <= 10_000 ? round1(n) || undefined : undefined;
}
