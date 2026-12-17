import * as React from "react";
import { kmTo, type Here } from "./here";
import { afterAdding, AUTO_OFF, spendable, type AutoPay } from "./autopay";
import { canStart, clockText, holdEnd, kwhUntil, MIN, nextTaken, sampleTaken, upcoming, type Booking, type Span } from "./booking";
import { CHARGERS, type Charger } from "./chargers";
import type { Why } from "./ending";
import { SAMPLE_ANSWER, SAMPLE_FOLLOW_UP, type Problem, type Report } from "./help";
import { leftOf, NO_EXTRAS, NO_LIMITS, usedOf, type Extras, type Limits, type Used } from "./limits";
import { billedKwh, billOf } from "./money";
import { ALL_ON, type Notice } from "./notices";
import { TAP_OFF, type TapSet } from "./tap";
import { carName, type Vehicle } from "./vehicles";
import { haptic } from "@/ui/haptics";

// The sample account behind the design: who is signed in, the wallet, past charges and the charge that is running. It lives above the pages,
// so a charge goes on while another page is open. The real app fills the same fields from the server.

export const STEPS = ["phone", "code", "you", "vehicle", "asklocation", "finding", "chargers", "tap", "tapnew", "amount", "allowance", "pay", "paying", "starting", "nostart", "asknotify", "charging", "done", "book", "booked", "booking", "missed", "nolocation", "nointernet", "empty"] as const;
export type Step = (typeof STEPS)[number];

export type PayKey = "wallet" | "gpay" | "phonepe" | "paytm" | "bhim" | "card" | "free";
export const PAY_NAME: Record<PayKey, string> = { wallet: "Wallet", gpay: "Google Pay", phonepe: "PhonePe", paytm: "Paytm", bhim: "BHIM", card: "Card or net banking", free: "Free allowance" };

export interface Charge {
  id: string;
  c: Charger;
  car?: Vehicle;
  kwh: number;
  by: PayKey;
  /** paid before the charge, or set aside in the wallet; 0 for a free one */
  paid: number;
  cost: number;
  back: number;
  start: number;
  end: number;
  why?: Why;
  stars?: number;
  /** what the driver wrote with the stars */
  review?: string;
}
export interface Live {
  c: Charger;
  car?: Vehicle;
  by: PayKey;
  paid: number;
  target: number;
  kwh: number;
  /** what it ends for when nothing happens before */
  ends: Why;
  /** the charger has no connection: it charges on, but the numbers stand still */
  lost?: boolean;
}
export interface Entry {
  id: string;
  kind: "add" | "charge" | "out" | "auto";
  text: string;
  at: number;
  amount: number;
}

/** Somebody who charges on this account, with limits of their own. */
export interface Member extends Limits, Extras {
  id: string;
  name: string;
  phone: string;
  used: Used;
}
export const MEMBERS_MAX = 3;

const DAY = 86_400_000;
const past = (id: string, at: number, days: number, hour: number, kwh: number, by: PayKey, paid: number): Charge => {
  const c = CHARGERS[at];
  const d = new Date(Date.now() - days * DAY);
  d.setHours(hour, 12, 0, 0);
  const bill = by === "free" ? { cost: 0, back: 0 } : billOf(paid, kwh, c.price);
  return { id, c, kwh, by, paid, ...bill, start: d.getTime(), end: d.getTime() + (kwh / c.kw) * 3_600_000 };
};

export const SAMPLE_CAR: Vehicle = { brand: "Tata", model: "Nexon EV", variant: "Creative 45", kwh: 45, km: 489 };

/** Design only: a whole charge takes this many seconds. */
const SECONDS = 60;

function useStoreValue() {
  const [signedIn, setSignedIn] = React.useState(false);
  const [phone, setPhone] = React.useState("");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [cars, setCars] = React.useState<Vehicle[]>([]);
  const [carAt, setCarAt] = React.useState("");
  const [bookings, setBookings] = React.useState<Booking[]>([]);
  const [others] = React.useState(() => sampleTaken(Date.now()));
  /** the booking that ended because nobody came */
  const [missed, setMissed] = React.useState<string | null>(null);
  /** a payment is under way: the booking is not cancelled until it is clear how it ended */
  const [inPay, setInPay] = React.useState(false);
  const [limits, setLimits] = React.useState<Limits>(NO_LIMITS);
  /** stop at the own limit, or only show it */
  const [limitStops, setLimitStops] = React.useState(true);
  const [members, setMembers] = React.useState<Member[]>([
    { id: "m1", name: "Priya", phone: "9999900002", day: 10, week: null, month: 120, ...NO_EXTRAS, hours: { from: 360, to: 1320 }, carry: true, extra: 10, extraUsed: 3, used: { day: 4.2, week: 18.6, month: 41.3 } },
    { id: "m2", name: "Arun", phone: "9999900003", day: null, week: null, month: null, ...NO_EXTRAS, used: { day: 0, week: 6.4, month: 22.8 } },
  ]);
  const [favs, setFavs] = React.useState<string[]>([]);
  /** where the phone is, while the app may know it */
  const [here, setHere] = React.useState<Here | null>(null);
  const [tell, setTell] = React.useState<string[]>([]);
  const [notices, setNotices] = React.useState<Record<Notice, boolean>>(ALL_ON);
  /** what was explained before the phone asked for it */
  const [explained, setExplained] = React.useState({ location: false, rough: false, notify: false, tap: false });
  /** holding the phone to a charger; stays on this phone */
  const [tap, setTap] = React.useState<TapSet>(TAP_OFF);
  const [auto, setAuto] = React.useState<AutoPay>(AUTO_OFF);
  const [reports, setReports] = React.useState<Report[]>([]);
  const [balance, setBalance] = React.useState(240);
  const [first] = React.useState(() => ({
    charges: [past("7F3A21", 0, 2, 18, 12.4, "gpay", 300), past("5C90E4", 2, 5, 21, 8, "free", 0), past("41B7D2", 1, 11, 9, 18.5, "wallet", 400), past("2E66A8", 0, 34, 17, 20, "phonepe", 300)],
  }));
  const [charges, setCharges] = React.useState<Charge[]>(first.charges);
  const [entries, setEntries] = React.useState<Entry[]>(() => [
    { id: "e2", kind: "charge", text: first.charges[2].c.site, at: first.charges[2].end, amount: -first.charges[2].cost },
    { id: "e1", kind: "add", text: "Google Pay", at: first.charges[2].start - 600_000, amount: 500 },
  ]);
  const [live, setLive] = React.useState<Live | null>(null);
  const [last, setLast] = React.useState<Charge | null>(null);
  /** what another page asks of the map page: show this charger (and charge there), or this step */
  const [ask, setAsk] = React.useState<{ charger?: string; charge?: boolean; tap?: boolean; step?: Step; booking?: string } | null>(null);
  /** design only: let the next payment fail */
  const [payFails, setPayFails] = React.useState(false);
  /** design only: the next charge does not start */
  const [startFails, setStartFails] = React.useState(false);

  // the first vehicle is used until another one is chosen
  const car = cars.find((v) => carName(v) === carAt) ?? cars[0] ?? null;
  const pickCar = (v: Vehicle) => setCarAt(carName(v));
  const addCar = (v: Vehicle) => {
    setCars((x) => (x.some((y) => carName(y).toLowerCase() === carName(v).toLowerCase()) ? x : [...x, v]));
    pickCar(v);
  };
  const removeCar = (v: Vehicle) => setCars((x) => (x.length > 1 ? x.filter((y) => y !== v) : x));

  const used = usedOf(charges, Date.now());
  /** What ends a charge here before the money does: somebody else's booking, or the own limit. */
  const capOf = (c: Charger, free: boolean): { kwh: number; text: string; why: Why } | null => {
    const now = Date.now();
    const next = nextTaken(others[c.id] ?? [], now);
    const byTime = next ? { why: "booking" as const, kwh: kwhUntil(c.kw, now, next.start), text: `Booked by others from ${clockText(next.start)}: up to ${kwhUntil(c.kw, now, next.start)} kWh.` } : null;
    const left = free || !limitStops ? null : leftOf(limits, used);
    const byLimit = left === null ? null : { why: "limit" as const, kwh: left, text: left > 0 ? `Your own limit leaves ${left} kWh.` : "Your own limit is used up." };
    return byLimit && (!byTime || byLimit.kwh < byTime.kwh) ? byLimit : byTime;
  };

  const start = (c: Charger, by: PayKey, paid: number, want: number) => {
    const cap = capOf(c, by === "free");
    const now = Date.now();
    setLast(null);
    setLive({ c, car: car ?? undefined, by, paid, target: cap ? Math.min(want, cap.kwh) : want, kwh: 0, ends: cap && cap.kwh < want ? cap.why : "paid" });
    setBookings((x) => x.map((b) => (b.state === "booked" && b.c.id === c.id && (inPay || canStart(b, now)) && b.start - now < 15 * MIN ? { ...b, state: "used" } : b)));
  };

  /** The times others have booked at a charger. */
  const takenAt = (c: Charger): Span[] => others[c.id] ?? [];
  /** The own bookings that are in the way of another one: at this charger, or for this vehicle anywhere. */
  const ownAt = (c: Charger, v: Vehicle | null, except?: string): Booking[] => upcoming(bookings).filter((b) => b.id !== except && (b.c.id === c.id || (!!v && carName(b.car) === carName(v))));
  const book = (c: Charger, v: Vehicle, span: Span) => {
    const id = Date.now().toString(36);
    setBookings((x) => [{ id, c, car: v, ...span, state: "booked" }, ...x]);
    return id;
  };
  /** Another time for a booking; the charger and the vehicle stay. */
  const moveBooking = (id: string, span: Span) => setBookings((x) => x.map((b) => (b.id === id ? { ...b, ...span } : b)));
  const cancelBooking = (id: string) => setBookings((x) => x.map((b) => (b.id === id ? { ...b, state: "cancelled" } : b)));
  const soon = upcoming(bookings)[0];
  /** Design only: moves the next booking so that this much of the 5 minutes is left, or makes one. */
  const tryBooking = (leftMs: number) => {
    const begin = Date.now() + leftMs - 5 * MIN;
    const b: Booking = soon ?? { id: Date.now().toString(36), c: CHARGERS[0], car: car ?? SAMPLE_CAR, start: 0, end: 0, state: "booked" };
    const moved = { ...b, start: begin, end: begin + (b.end - b.start || 60 * MIN) };
    setBookings((x) => [moved, ...x.filter((y) => y.id !== b.id)]);
    setAsk({ booking: b.id });
  };

  // Nobody started within 5 minutes of the booked time: the booking is cancelled. The server does this in the real app.
  React.useEffect(() => {
    if (!soon || inPay) return;
    const t = setTimeout(() => {
      setBookings((x) => x.map((b) => (b.id === soon.id ? { ...b, state: "missed" } : b)));
      setMissed(soon.id);
      haptic.bad();
    }, Math.max(0, holdEnd(soon) - Date.now()));
    return () => clearTimeout(t);
  }, [soon, inPay]);

  const finish = React.useCallback((run: Live, why: Why) => {
    const l = { ...run, kwh: billedKwh(run.kwh) };
    const bill = l.by === "free" ? { cost: 0, back: 0 } : billOf(l.paid, l.kwh, l.c.price);
    const end = Date.now();
    const done: Charge = { id: end.toString(16).slice(-6).toUpperCase(), c: l.c, car: l.car, kwh: l.kwh, by: l.by, paid: l.paid, ...bill, why, start: end - (l.kwh / l.c.kw) * 3_600_000, end };
    setLive(null);
    setLast(done);
    setCharges((x) => [done, ...x]);
    if (l.by === "wallet") {
      setBalance((b) => Math.round((b - bill.cost) * 100) / 100);
      setEntries((x) => [{ id: done.id, kind: "charge", text: l.c.site, at: end, amount: -bill.cost }, ...x]);
    }
    if (why === "you" || why === "paid" || why === "limit" || why === "booking") haptic.good();
    else haptic.bad();
  }, []);

  React.useEffect(() => {
    if (!live) return;
    if (live.lost) {
      // design only: the connection is back after a while, and the numbers catch up
      const t = setTimeout(() => setLive({ ...live, lost: false, kwh: Math.min(live.target, live.kwh + live.target / 6) }), 10_000);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      const kwh = Math.min(live.target, live.kwh + live.target / (SECONDS * 2));
      if (kwh >= live.target - 1e-6) finish({ ...live, kwh: live.target }, live.ends);
      else setLive({ ...live, kwh });
    }, 500);
    return () => clearTimeout(t);
  }, [live, finish]);

  /** Paid, but the charger did not start: everything goes back. In the wallet nothing was taken yet. */
  const notStarted = (c: Charger, by: PayKey, paid: number) => {
    if (by === "wallet" || by === "free") return;
    const now = Date.now();
    setCharges((x) => [{ id: now.toString(16).slice(-6).toUpperCase(), c, car: car ?? undefined, kwh: 0, by, paid, cost: 0, back: paid, start: now, end: now, why: "nostart" }, ...x]);
  };
  /** Design only: something happens to the charge that runs, or to a sample one. */
  const tryBreak = (how: "power" | "fault" | "unplugged" | "lost") => {
    const run: Live = live ?? { c: CHARGERS[0], car: car ?? undefined, by: "gpay", paid: 500, target: 33.3, kwh: 8.2, ends: "paid" };
    if (how === "lost") setLive({ ...run, lost: true });
    else finish(run, how);
    setAsk({ step: how === "lost" ? "charging" : "done" });
  };

  const addReport = (problem: Problem, text: string, charge?: string) => {
    const at = Date.now();
    const id = at.toString(36).slice(-6).toUpperCase();
    setReports((x) => [{ id, problem, charge, at, state: "sent", seen: true, messages: text ? [{ me: true, text, at }] : [] }, ...x]);
    return id;
  };
  const changeReport = (id: string, f: (r: Report) => Report) => setReports((x) => x.map((r) => (r.id === id ? f(r) : r)));
  const writeReport = (id: string, text: string) => changeReport(id, (r) => ({ ...r, state: "sent", messages: [...r.messages, { me: true, text, at: Date.now() }] }));
  const closeReport = (id: string) => changeReport(id, (r) => ({ ...r, state: "closed" }));
  const readReport = (id: string) => changeReport(id, (r) => (r.seen ? r : { ...r, seen: true }));
  // Design only: WayTara answers after some seconds.
  const waiting = reports.find((r) => r.state === "sent");
  React.useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => {
      const again = waiting.messages.some((m) => !m.me);
      setReports((x) => x.map((r) => (r.id === waiting.id ? { ...r, state: "answered", seen: false, messages: [...r.messages, { me: false, text: again ? SAMPLE_FOLLOW_UP : SAMPLE_ANSWER[r.problem], at: Date.now() }] } : r)));
      haptic.good();
    }, 8000);
    return () => clearTimeout(t);
  }, [waiting]);

  const move = (kind: "add" | "out", amount: number, text: string) => {
    if (kind === "add") setAuto((a) => afterAdding(a, balance + amount));
    setBalance((b) => Math.round((b + (kind === "add" ? amount : -amount)) * 100) / 100);
    setEntries((x) => [{ id: String(Date.now()), kind, text, at: Date.now(), amount: kind === "add" ? amount : -amount }, ...x]);
  };
  /** Design only: shows AutoPay with an amount due, after the bank paid it, or after the bank refused. */
  const tryAuto = (how: "due" | "paid" | "refused") => {
    const owed = balance < 0 ? -balance : 185;
    setAuto((a) => ({ ...(a.status === "off" ? { ...a, since: Date.now() } : a), status: how === "refused" ? "refused" : "on" }));
    setBalance(how === "paid" ? 0 : -owed);
    if (how === "paid") setEntries((x) => [{ id: String(Date.now()), kind: "auto", text: "From your bank", at: Date.now(), amount: owed }, ...x]);
  };
  /** set aside in the wallet for the charge that is running */
  const held = live?.by === "wallet" ? live.paid : 0;
  const flip = (set: React.Dispatch<React.SetStateAction<string[]>>) => (id: string) => set((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  const rate = (id: string, stars: number, review?: string) => {
    const put = (c: Charge): Charge => (c.id === id ? { ...c, stars, review: review?.trim() || undefined } : c);
    setCharges((x) => x.map(put));
    setLast((l) => l && put(l));
  };
  const signOut = () => {
    setSignedIn(false);
    setPhone("");
    setAsk({ step: "phone" });
  };

  return { signedIn, setSignedIn, phone, setPhone, name, setName, email, setEmail, cars, car, addCar, pickCar, removeCar, bookings, soon, book, moveBooking, cancelBooking, takenAt, ownAt, tryBooking, missed, setMissed, setInPay, limits, setLimits, limitStops, setLimitStops, used, capOf, members, setMembers, favs, fav: flip(setFavs), here, setHere, km: (c: Charger) => kmTo(here, c), tell, tellMe: flip(setTell), notices, setNotices, explained, setExplained, tap, setTap, auto, setAuto, tryAuto, reports, addReport, writeReport, closeReport, readReport, balance, held, spendable: spendable(balance, held, auto), entries, move, charges, live, last, start, stop: () => live && finish(live, "you"), tryBreak, startFails, setStartFails, notStarted, rate, ask, setAsk, payFails, setPayFails, signOut };
}

const Store = React.createContext<ReturnType<typeof useStoreValue> | null>(null);
export function StoreProvider({ children }: { children: React.ReactNode }) {
  return <Store.Provider value={useStoreValue()}>{children}</Store.Provider>;
}
export function useStore() {
  const s = React.useContext(Store);
  if (!s) throw new Error("StoreProvider is missing");
  return s;
}

const D = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const H = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
export const dayText = (t: number) => D.format(t);
export const timeText = (t: number) => `${D.format(t)}, ${H.format(t)}`;
export const monthText = (t: number) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(t);
