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

/** What an account's owner can set for a person besides limits. */
export interface Extras {
  /** minutes of the day between which they may charge; from after to goes over midnight */
  hours: { from: number; to: number } | null;
  /** kWh left over on one day count for the next days, until Sunday */
  carry: boolean;
  /** kWh on top of the limits, used once a limit is reached, and what is used of them */
  extra: number;
  extraUsed: number;
}
export const NO_EXTRAS: Extras = { hours: null, carry: false, extra: 0, extraUsed: 0 };
export const extraLeft = (x: Extras) => Math.max(0, round1(x.extra - x.extraUsed));

/** The day's limit. With carry forward it counts from Monday: three days of 10 kWh with 18 used leaves 12 today. The same sum as on the server. */
export function todayLimit(day: number, carry: boolean, used: Used, now: number): number {
  if (!carry) return day;
  const days = ((new Date(now).getDay() + 6) % 7) + 1;
  return round1(Math.max(0, day * days - used.week) + used.day);
}

export function inHours(h: Extras["hours"], now: number): boolean {
  if (!h) return true;
  const d = new Date(now);
  const m = d.getHours() * 60 + d.getMinutes();
  return h.from < h.to ? m >= h.from && m < h.to : m >= h.from || m < h.to;
}

/** 6 am, 10:30 pm: for minutes of a day. */
export function minuteText(m: number): string {
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}
/** Half an hour earlier or later, around the clock. */
export const stepMinute = (m: number, by: -30 | 30) => (m + by + 1440) % 1440;
