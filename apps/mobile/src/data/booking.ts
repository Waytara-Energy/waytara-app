import { CHARGERS, hoursOn, type Charger } from "./chargers";
import type { Vehicle } from "./vehicles";

// Booking a charger for a day and a time. No screen code, so the rules can be tested. In the real app the server keeps the bookings and applies
// the same rules; the phone only shows them.

export const MIN = 60_000;
/** Who has not started charging this long after the booked time loses the booking. */
export const HOLD_MIN = 10;
/** The driver may start this long before the booked time, when the charger is free. */
export const EARLY_MIN = 15;
/** How many days ahead can be booked, today included. */
const DAYS = 7;
export const LENGTHS = [30, 60, 120, 180, 240, 360];

export interface Span {
  start: number;
  end: number;
}
export interface Booking extends Span {
  id: string;
  c: Charger;
  car: Vehicle;
  state: "booked" | "used" | "missed" | "cancelled";
  /** when it was booked */
  bookedAt?: number;
  /** which plug of the charger */
  plug?: number;
  /** a cancelled one: by the driver, moved to another time, or by the site */
  why?: "you" | "moved" | "site";
  /** the charge it led to (the receipt), and its units */
  charge?: string;
  kwh?: number;
}

export const holdEnd = (b: Span) => b.start + HOLD_MIN * MIN;
/** Before the time, in the minutes the charger is held, or too late. */
export const phaseOf = (b: Span, now: number): "before" | "hold" | "over" => (now < b.start ? "before" : now < holdEnd(b) ? "hold" : "over");
export const canStart = (b: Span, now: number) => now >= b.start - EARLY_MIN * MIN && now < holdEnd(b);
/** The bookings still to come, soonest first. */
export const upcoming = (list: Booking[]) => list.filter((b) => b.state === "booked").sort((a, b) => a.start - b.start);

/** The midnights of the days that can be booked. */
export function daysFrom(now: number): number[] {
  return Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    return d.getTime();
  });
}

const clash = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/** Every half hour of a day that a booking of this length can start at, while the site is open; `free` is false when it touches a taken time. */
export function startsOf(c: Charger, day: number, minutes: number, taken: Span[], now: number): { at: number; free: boolean }[] {
  const open = hoursOn(c, new Date(day).getDay());
  const [from, to] = open ?? [0, 24];
  const whole = !open || (from === 0 && to === 24);
  const out: { at: number; free: boolean }[] = [];
  for (let m = from * 60; m < to * 60; m += 30) {
    if (!whole && m + minutes > to * 60) break;
    const d = new Date(day);
    d.setHours(0, m, 0, 0);
    const at = d.getTime();
    if (at < now) continue;
    const span = { start: at, end: at + minutes * MIN };
    out.push({ at, free: !taken.some((t) => clash(t, span)) });
  }
  return out;
}

/** The start that a press on this half hour means: the half hour itself, or an earlier one whose booking still covers it. Null: there is no room. */
export function startAt(starts: { at: number; free: boolean }[], half: number, minutes: number): number | null {
  const fits = starts.filter((x) => x.free && x.at <= half && x.at + minutes * MIN > half);
  return fits.length ? fits[fits.length - 1].at : null;
}

/** The longest booking. */
export const LONG_MAX = Math.max(...LENGTHS);
/** A vehicle can have this many bookings to come, never two at the same time. */
export const BOOKINGS_MAX = 3;
/** The booking that is long enough for these units: whole half hours. */
export const minutesForUnits = (kwh: number, kw: number) => Math.max(30, Math.ceil((kwh / kw) * 2 - 1e-9) * 30);

/** When the next booking of somebody else starts. A charge has to end by then. */
export const nextTaken = (taken: Span[], now: number) => taken.filter((t) => t.start > now).sort((a, b) => a.start - b.start)[0];
/** What fits in until a time, rounded down to one decimal. */
export const kwhUntil = (kw: number, now: number, until: number) => Math.floor(((kw * (until - now)) / 3_600_000) * 10 + 1e-9) / 10;

const C = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
const W = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" });
export const clockText = (t: number) => C.format(t).replace(/:00(?=\D)/, "").replace(/ /g, " ").toLowerCase();
export function dayName(t: number, now: number): string {
  const [today, tomorrow, after] = daysFrom(now);
  return t >= today && t < tomorrow ? "Today" : t >= tomorrow && t < after ? "Tomorrow" : W.format(t);
}
export const whenText = (t: number, now: number) => `${dayName(t, now)}, ${clockText(t)}`;
/** 4:32, counting down; a second that has begun still counts. */
export function countText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Design only: times other drivers have booked, counted from when the app was opened. */
export function sampleTaken(now: number): Record<string, Span[]> {
  const half = Math.ceil(now / (30 * MIN)) * 30 * MIN;
  const at = (h: number, long: number): Span => ({ start: half + h * 60 * MIN, end: half + (h + long) * 60 * MIN });
  const out: Record<string, Span[]> = { office: [at(3, 1.5), at(21, 2)], hub: [at(2, 1), at(4, 0.5), at(24, 2)], home: [at(5, 3)], mall: [at(18, 1)] };
  for (const c of CHARGERS) if (c.state === "busy" && c.freeInMin) (out[c.id] ??= []).push({ start: now - 1, end: now + c.freeInMin * MIN });
  return out;
}
