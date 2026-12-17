// Booked times of a charger: shared by the customer dashboard (its calendar) and the charge app. Client-safe. Days and clock times are India's.
// The database keeps them in charge_bookings and decides who may book, start and pay (migration 20261231000000).

import { clockText, dayOf, whenWords } from "./status";

const MIN = 60_000;
export const DAY_MS = 86_400_000;
/** days a driver can book ahead, today included */
export const BOOK_DAYS = 7;
/** how long the charger is held after the booked time */
export const HOLD_MIN = 5;

export type BookingState = "booked" | "used" | "missed" | "cancelled";

/** A charger's next taken time, as a driver's page knows it. */
export interface Taken {
  from: string;
  to: string;
  /** kept free by the site, not booked by a driver */
  block: boolean;
  /** this driver's own booking */
  mine: boolean;
}

/** Nobody else can start from 5 minutes before the time. */
export const holdsNow = (t: Taken | null | undefined, now: number) => !!t && !t.mine && Date.parse(t.from) <= now + HOLD_MIN * MIN && Date.parse(t.to) > now;

/** "Booked from 4 pm", "Booked until 5:30 pm", "Reserved by the site until tomorrow, 9 am", "You booked it from 4 pm"; null once it is over. */
export function takenText(t: Taken | null | undefined, now: number): string | null {
  if (!t || Date.parse(t.to) <= now) return null;
  const began = Date.parse(t.from) <= now;
  const at = Date.parse(began ? t.to : t.from);
  const who = t.mine ? "You booked it" : t.block ? "Reserved by the site" : "Booked";
  return `${who} ${began ? "until" : "from"} ${dayOf(at) === dayOf(now) ? clockText(at) : whenWords(at, now).replace(/^on /, "")}`;
}

/** Midnight in India of a day ("2026-12-19"), as a moment. */
export const dayStart = (day: string) => Date.parse(`${day}T00:00:00+05:30`);

/** The next `n` days from today: { day: "2026-12-19", top: "Sat", date: "19" }. */
export function nextDays(now: number, n: number): { day: string; top: string; date: string }[] {
  return Array.from({ length: n }, (_, i) => {
    const t = now + i * DAY_MS;
    return {
      day: dayOf(t),
      top: i === 0 ? "Today" : new Date(t).toLocaleDateString("en-US", { timeZone: "Asia/Kolkata", weekday: "short" }),
      date: new Date(t).toLocaleDateString("en-US", { timeZone: "Asia/Kolkata", day: "numeric" }),
    };
  });
}

/** The part of a time that falls on a day, in % of its 24 hours; null when none does. */
export function onDay(a: { start_at: string; end_at: string }, day: string): { left: number; width: number } | null {
  const d = dayStart(day);
  const from = Math.max(Date.parse(a.start_at), d);
  const to = Math.min(Date.parse(a.end_at), d + DAY_MS);
  return to > from ? { left: ((from - d) / DAY_MS) * 100, width: ((to - from) / DAY_MS) * 100 } : null;
}

/** "4 pm to 5:30 pm", "Fri 18 Dec, 10 pm to Sat 19 Dec, 6 am". */
export function spanText(startAt: string, endAt: string): string {
  const a = Date.parse(startAt);
  const b = Date.parse(endAt);
  if (dayOf(a) === dayOf(b - 1)) return `${clockText(a)} to ${b === dayStart(dayOf(b)) ? "midnight" : clockText(b)}`;
  const words = (t: number) => whenWords(t, 0).replace(/^on /, "");
  return `${words(a)} to ${words(b)}`;
}
