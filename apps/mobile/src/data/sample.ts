import * as React from "react";
import { kmTo, nearest, type Here } from "./here";
import type { Ask, Charge, Entry, Job, Live, Member, Paid, PayKey, PayView } from "./account";
import { PAY_NAME } from "./account";
import { afterAdding, AUTO_OFF, spendable, type AutoPay } from "./autopay";
import { canStart, clockText, holdEnd, kwhUntil, MIN, nextTaken, sampleTaken, upcoming, type Booking, type Span } from "./booking";
import { bestAt, CHARGERS, payPrice, type Charger } from "./chargers";
import type { Why } from "./ending";
import { SAMPLE_ANSWER, SAMPLE_FOLLOW_UP, type Pick, type Problem, type Report } from "./help";
import { leftOf, NO_EXTRAS, NO_LIMITS, usedOf, type Limits } from "./limits";
import { billedKwh, billOf } from "./money";
import { ALL_ON, type Notice } from "./notices";
import { readScan, type MyAsk, type PrivateCharger, type Scanned } from "./scan";
import { TAP_OFF, type TapSet } from "./tap";
import { carName, type Vehicle } from "./vehicles";
import { wait } from "./wait";
import { haptic } from "@/ui/haptics";

// The sample account behind the design: who is signed in, the wallet, past charges and the charge that is running. It lives above the pages, so a
// charge goes on while another page is open. Nothing is sent anywhere; what the server would answer comes after a few seconds. The website uses the
// real account instead (live/store.ts), which has the same fields.

const DAY = 86_400_000;
const past = (id: string, at: number, days: number, hour: number, kwh: number, by: PayKey, paid: number): Charge => {
  const c = CHARGERS[at];
  const d = new Date(Date.now() - days * DAY);
  d.setHours(hour, 12, 0, 0);
  const bill = by === "free" ? { cost: 0, back: 0 } : billOf(paid, kwh, payPrice(c));
  return { id, c, kwh, by, paid, ...bill, start: d.getTime(), end: d.getTime() + (kwh / c.kw) * 3_600_000 };
};

export const SAMPLE_CAR: Vehicle = { brand: "Tata", model: "Nexon EV", variant: "Creative 45", kwh: 45, km: 489 };

/** For the design the code is always this one; the real one comes by SMS. */
export const SAMPLE_CODE = "123456";

const OFF = { error: "" };

/** Design only: a whole charge takes this many seconds. */
const SECONDS = 60;

export function useSampleAccount() {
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
  const [ask, setAsk] = React.useState<Ask | null>(null);
  /** design only: let the next payment fail */
  const [payFails, setPayFails] = React.useState(false);
  /** design only: the next charge does not start */
  const [startFails, setStartFails] = React.useState(false);
  // what they are when the answer comes, not when the question was asked
  const payFailsNow = React.useRef(false);
  const startFailsNow = React.useRef(false);
  React.useEffect(() => {
    payFailsNow.current = payFails;
    startFailsNow.current = startFails;
  }, [payFails, startFails]);

  // the first vehicle is used until another one is chosen
  const car = cars.find((v) => carName(v) === carAt) ?? cars[0] ?? null;
  const pickCar = (v: Vehicle) => setCarAt(carName(v));
  const addCar = async (v: Vehicle): Promise<string | null> => {
    setCars((x) => (x.some((y) => carName(y).toLowerCase() === carName(v).toLowerCase()) ? x : [...x, v]));
    pickCar(v);
    return null;
  };
  const setPlate = async (v: Vehicle, plate: string | null): Promise<string | null> => {
    setCars((x) => x.map((y) => (y === v ? { ...y, plate: plate ?? undefined } : y)));
    return null;
  };
  const removeCar = async (v: Vehicle): Promise<string | null> => {
    setCars((x) => (x.length > 1 ? x.filter((y) => y !== v) : x));
    return null;
  };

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

  // the car is "plugged in" a few seconds after it is asked for
  const [watch, setWatch] = React.useState<string | null>(null);
  const [plugged, setPlugged] = React.useState(false);
  React.useEffect(() => {
    if (!watch || plugged) return;
    const t = setTimeout(() => {
      setPlugged(true);
      haptic.good();
    }, 5000);
    return () => clearTimeout(t);
  }, [watch, plugged]);

  /** The payment comes in by itself after a while. */
  const pay = async (o: { c: Charger; amount: number; by: PayKey; order?: string }, off?: AbortSignal): Promise<Paid> => {
    if (!(await wait(2500, off))) return OFF;
    if (payFailsNow.current) {
      setPayFails(false);
      return { error: "The payment did not go through. Nothing was taken. Try again or choose another way." };
    }
    return { job: { by: o.by, paid: o.amount, kwh: o.amount / payPrice(o.c) } };
  };
  /** The charger is told to start; what went wrong, or null when it charges. */
  const begin = async (c: Charger, job: Job, off?: AbortSignal): Promise<string | null> => {
    if (!(await wait(3000, off))) return "";
    if (startFailsNow.current) {
      setStartFails(false);
      return `${c.site}, ${c.label} did not answer.`;
    }
    start(c, job.by, job.paid, job.kwh ?? 0);
    return null;
  };

  const start = (c: Charger, by: PayKey, paid: number, want: number) => {
    const cap = capOf(c, by === "free");
    const now = Date.now();
    setLast(null);
    setLive({ c, car: car ?? SAMPLE_CAR, by, paid, target: cap ? Math.min(want, cap.kwh) : want, kwh: 0, ends: cap && cap.kwh < want ? cap.why : "paid" });
    setBookings((x) => x.map((b) => (b.state === "booked" && b.c.id === c.id && (inPay || canStart(b, now)) && b.start - now < 15 * MIN ? { ...b, state: "used" } : b)));
  };

  /** The times others have booked at a charger. */
  const takenAt = (c: Charger): Span[] => others[c.id] ?? [];
  /** The own bookings that are in the way of another one: at this charger, or for this vehicle anywhere. */
  const ownAt = (c: Charger, v: Vehicle | null, except?: string): Booking[] => upcoming(bookings).filter((b) => b.id !== except && (b.c.id === c.id || (!!v && carName(b.car) === carName(v))));
  const book = async (c: Charger, v: Vehicle, span: Span): Promise<{ id: string } | { error: string }> => {
    const id = Date.now().toString(36);
    setBookings((x) => [{ id, c, car: v, ...span, state: "booked" }, ...x]);
    return { id };
  };
  /** Another time for a booking; the charger and the vehicle stay. */
  const moveBooking = async (id: string, span: Span): Promise<{ id: string } | { error: string }> => {
    setBookings((x) => x.map((b) => (b.id === id ? { ...b, ...span } : b)));
    return { id };
  };
  const cancelBooking = async (id: string): Promise<string | null> => {
    setBookings((x) => x.map((b) => (b.id === id ? { ...b, state: "cancelled" } : b)));
    return null;
  };
  const soon = upcoming(bookings)[0];
  /** Design only: moves the next booking so that this much of the 10 minutes is left, or makes one. */
  const tryBooking = (leftMs: number) => {
    const begin = Date.now() + leftMs - 5 * MIN;
    const b: Booking = soon ?? { id: Date.now().toString(36), c: CHARGERS[0], car: car ?? SAMPLE_CAR, start: 0, end: 0, state: "booked" };
    const moved = { ...b, start: begin, end: begin + (b.end - b.start || 60 * MIN) };
    setBookings((x) => [moved, ...x.filter((y) => y.id !== b.id)]);
    setAsk({ booking: b.id });
  };

  // Nobody started within 10 minutes of the booked time: the booking is cancelled. The server does this in the real app.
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
    const bill = l.by === "free" ? { cost: 0, back: 0 } : billOf(l.paid, l.kwh, payPrice(l.c));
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
      const t = setTimeout(() => setLive({ ...live, lost: false, kwh: Math.min(live.target ?? 10, live.kwh + (live.target ?? 10) / 6) }), 10_000);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      const target = live.target ?? 10;
      const kwh = Math.min(target, live.kwh + target / (SECONDS * 2));
      if (kwh >= target - 1e-6) finish({ ...live, kwh: target }, live.ends);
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

  const shown = (files: Pick[]) => files.map((f) => ({ url: f.uri, name: f.name, image: f.type.startsWith("image/") }));
  const addReport = async (problem: Problem, text: string, charge?: string, files: Pick[] = []): Promise<{ id: string; no: string } | { error: string }> => {
    const at = Date.now();
    const id = at.toString(36).slice(-6).toUpperCase();
    setReports((x) => [{ id, no: id, problem, charge, at, state: "sent", seen: true, messages: text || files.length ? [{ me: true, text, at, files: shown(files) }] : [] }, ...x]);
    return { id, no: id };
  };
  const changeReport = (id: string, f: (r: Report) => Report) => setReports((x) => x.map((r) => (r.id === id ? f(r) : r)));
  const writeReport = async (id: string, text: string, files: Pick[] = []): Promise<string | null> => {
    changeReport(id, (r) => ({ ...r, state: "sent", messages: [...r.messages, { me: true, text, at: Date.now(), files: shown(files) }] }));
    return null;
  };
  const rateReport = async (id: string, stars: number, _text?: string): Promise<string | null> => {
    changeReport(id, (r) => ({ ...r, rating: stars }));
    return null;
  };
  const closeReport = async (id: string): Promise<string | null> => {
    changeReport(id, (r) => ({ ...r, state: "closed" }));
    return null;
  };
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
  const topUp = async (amount: number, by: PayKey, off?: AbortSignal, /** paid on another page already */ _order?: string): Promise<string | null> => {
    const r = await pay({ c: CHARGERS[0], amount, by }, off);
    if ("error" in r) return r.error;
    move("add", amount, PAY_NAME[by]);
    return null;
  };
  const takeOut = async (amount: number): Promise<string | null> => {
    move("out", amount, "Back to your bank");
    return null;
  };
  const autoOn = async (below: number, topup: number, app: PayKey, off?: AbortSignal): Promise<string | null> => {
    const r = await pay({ c: CHARGERS[0], amount: 1, by: app }, off);
    if ("error" in r) return r.error && "AutoPay was not approved, so it is still off. Try again or choose another app.";
    setAuto({ status: "on", below, topup, app, since: Date.now() });
    return null;
  };
  const autoOff = async (): Promise<string | null> => {
    setAuto(AUTO_OFF);
    return null;
  };
  const phoneChanged = async (ten: string) => setPhone(ten);
  const saveYou = async (n: string, e: string): Promise<string | null> => {
    setName(n);
    setEmail(e);
    return null;
  };
  const saveLimits = async (l: Limits): Promise<string | null> => {
    setLimits(l);
    return null;
  };
  /** One without an id is new. `more`: extra kWh on top of what they had. */
  const saveMember = async (m: Omit<Member, "id" | "used"> & { id?: string }, more = 0): Promise<string | null> => {
    const next = { ...m, extra: m.extra + more };
    setMembers((x) => (m.id ? x.map((y) => (y.id === m.id ? { ...y, ...next, id: y.id } : y)) : [...x, { used: { day: 0, week: 0, month: 0 }, ...next, id: Date.now().toString(36) }]));
    return null;
  };
  const removeMember = async (id: string): Promise<string | null> => {
    setMembers((x) => x.filter((y) => y.id !== id));
    return null;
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
  const signOut = async () => {
    setSignedIn(false);
    setPhone("");
    setAsk({ step: "phone" });
  };
  const checkCode = async (code: string): Promise<string | null> => {
    if (code !== SAMPLE_CODE) return "That code is not right. Check the SMS and try again.";
    setSignedIn(true);
    return null;
  };

  return {
    // who it is
    signedIn, signKnown: true, setSignedIn, phone, setPhone, sendCode: async (): Promise<string | null> => null, checkCode, name, setName, email, setEmail, saveYou, phoneChanged, signOut,
    deleteAccount: async (): Promise<string | null> => {
      await signOut();
      return null;
    },
    cars, car, addCar, pickCar, removeCar, setPlate,
    // the chargers: the sample ones are always there
    ready: true as boolean, trouble: false as boolean, chargers: CHARGERS, reload: async (): Promise<void> => undefined,
    /** Here is the phone: the charger that is nearest to it. */
    near: (h: Here): string => bestAt(CHARGERS, nearest(h, CHARGERS)).id,
    /** A charger with what this driver has there now, or what is wrong. */
    look: async (id: string): Promise<Charger | string> => CHARGERS.find((x) => x.id === id) ?? "We do not know this charger.",
    scan: async (text: string): Promise<Scanned> => readScan(text),
    /** A private charger this number may not use, to ask its owner (none in the sample world). */
    privateCharger: async (_id: string): Promise<PrivateCharger | "allowed" | null> => null,
    /** Asks the owner for access, for this many kWh: the request, or what went wrong. */
    askAccess: async (_id: string, _kwh: number, _amount: number | null, _note: string): Promise<{ id: string } | { error: string }> => ({ error: "This is the design preview: requests go to the owner in the real app." }),
    /** Takes back a request that still waits; what went wrong, or null. */
    cancelAsk: async (_id: string): Promise<string | null> => null,
    /** the requests that wait for an owner, and a number that grows when an owner answered one */
    asks: [] as MyAsk[],
    answered: 0,
    /** Reads the taken times and the reviews of a charger, for the card that opens. */
    loadTimes: (id: string) => void id, loadReviews: (id: string) => void id,
    here, setHere, km: (c: Charger) => kmTo(here, c), drive: (_c: Charger): number | undefined => undefined, roadsFor: (_list: Charger[]) => {}, favs, fav: flip(setFavs), tell, tellMe: flip(setTell),
    // bookings
    bookings, soon, book, moveBooking, cancelBooking, takenAt, ownAt, missed, setMissed, setInPay,
    // a charge
    setWatch, plugged, setPlugged, pay, payView: null as PayView | null, begin, charges, live, last, start, stop: async (): Promise<string | null> => (live && finish(live, "you"), null), notStarted, rate, review: async (_charger: string, _stars: number, _text?: string) => true, capOf,
    // money
    balance, held, spendable: spendable(balance, held), walletTest: false as boolean, entries, topUp, takeOut, auto, autoOn, autoOff,
    // limits, and who else charges on this account (or on whose account this driver charges)
    limits, saveLimits, limitStops, setLimitStops, used, members, saveMember, removeMember, memberOf: null as { name: string; phone: string } | null, leaveFamily: async (): Promise<string | null> => null,
    // WayTara and this phone
    reports, addReport, writeReport, closeReport, readReport, rateReport, notices, setNotices, explained, setExplained, tap, setTap, ask, setAsk,
    /** asks for notifications; why not, or null */
    allowNotices: async (): Promise<string | null> => null,
    // design only
    tryBooking, tryAuto, tryBreak, payFails, setPayFails, startFails, setStartFails,
  };
}
