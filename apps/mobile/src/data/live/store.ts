import * as React from "react";
import { AppState, Platform } from "react-native";
import { addNetworkStateListener } from "expo-network";
import { say } from "@/ui/say";
import type { Ask, Charge, Job, Member, Paid, PayKey, PayView } from "../account";
import { AUTO_OFF } from "../autopay";
import { clockText, holdEnd, kwhUntil, nextTaken, upcoming, type Booking, type Span } from "../booking";
import { bestAt, type Charger, type Review } from "../chargers";
import type { Why } from "../ending";
import type { Pick, Problem } from "../help";
import { kmBetween, kmTo, nearest, type Here } from "../here";
import { leftOf, NO_LIMITS, type Limits } from "../limits";
import { ALL_ON } from "../notices";
import { readCode, type MyAsk, type PrivateCharger, type Scanned } from "../scan";
import type { Account } from "../store";
import { TAP_OFF } from "../tap";
import { carName, type Vehicle } from "../vehicles";
import { wait } from "../wait";
import { call, errorOf, type Answer } from "./api";
import { keep, kept } from "./keep";
import { dropList, readList, saveList } from "./last-list";
import {
  autoOf,
  hhmm,
  limitsOf,
  liveOf,
  ten,
  toBooking,
  toCar,
  toCharger,
  toCharges,
  toEntry,
  toMember,
  toReport,
  toReview,
  usedIn,
  viewCharger,
  withView,
  type WireBooking,
  type WireCar,
  type WireEntry,
  type WireFound,
  type WireHistory,
  type WireMember,
  type WireProfile,
  type WireReport,
  type WireReview,
  type WireView,
} from "./map";
import { approved, onPhone, openApp, openPayment, settled, type Apps, type Mode } from "./pay";
import { sendSms, signIn } from "./phone";
import { SERVER } from "./on";
import { onNotice, pushAgain, pushOff, pushOn, worker } from "./push";

// The real account, for the website: the same fields as the sample account (sample.ts), read from WayTara's server and kept up to date while the
// page is open. What the server sends stays here as it came; what the screens show is worked out from it.

const PHOTOS = `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/${SERVER ? "site-photos" : "charge-photos"}`;
const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
const NO_HISTORY: WireHistory = { phone: "", charges: [], payments: [] };
const OFF = { error: "" };
/** how often a charger is asked while somebody stands there, and the whole map */
const CLOSE = 4000;
const FAR = 60_000;
const none = () => undefined;

interface WireFamily {
  members: WireMember[];
  member_of: { owner_phone: string; owner_name: string | null } | null;
}

/** Runs now, every `ms` while the page can be seen, and when it is looked at again. */
function useEvery(ms: number, on: boolean, key: string, run: () => void) {
  const go = React.useEffectEvent(run);
  React.useEffect(() => {
    if (!on) return;
    // a web page says whether it can be seen through the document; the phone app through AppState
    const web = typeof document !== "undefined";
    const seen = () => (web ? document.visibilityState === "visible" : AppState.currentState === "active");
    const tick = () => seen() && go();
    const t = setInterval(tick, ms);
    if (web) document.addEventListener("visibilitychange", tick);
    const app = web ? null : AppState.addEventListener("change", tick);
    return () => {
      clearInterval(t);
      if (web) document.removeEventListener("visibilitychange", tick);
      app?.remove();
    };
  }, [ms, on, key]);
}

/** A place rounded to about 500 m: road distances are asked again only after the driver moved that far. */
const spot = (h: Here) => `${(Math.round(h.lat * 200) / 200).toFixed(3)},${(Math.round(h.lng * 200) / 200).toFixed(3)}`;

export function useLiveAccount(): Account {
  // ---- what the server said
  const [session, setSession] = React.useState<"?" | "in" | "out">("?");
  const [trouble, setTrouble] = React.useState(false);
  // the list from the last time shows at once; the fresh one from the server replaces it
  const [found, setFound] = React.useState<{ list: WireFound[]; at: number } | null>(() => readList());
  const [views, setViews] = React.useState<Record<string, { v: WireView; at: number }>>({});
  const [reviews, setReviews] = React.useState<Record<string, Review[]>>({});
  const [times, setTimes] = React.useState<Record<string, Span[]>>({});
  const [profile, setProfile] = React.useState<WireProfile | null>(null);
  const [history, setHistory] = React.useState<WireHistory>(NO_HISTORY);
  const [mine, setMine] = React.useState<WireReview[]>([]);
  const [ledger, setLedger] = React.useState<WireEntry[]>([]);
  const [family, setFamily] = React.useState<WireFamily | null>(null);
  const [carList, setCarList] = React.useState<WireCar[]>([]);
  const [bookList, setBookList] = React.useState<WireBooking[]>([]);
  const [reportList, setReportList] = React.useState<WireReport[]>([]);
  /** the charge that runs, as its charger last told it */
  const [run, setRun] = React.useState<{ id: string; session: string; v: WireView } | null>(null);
  const [lastId, setLastId] = React.useState<string | null>(null);

  // ---- what only this page knows
  const [typed, setTyped] = React.useState("");
  const [carAt, setCarAt] = React.useState(() => kept("car", ""));
  const [favs, setFavs] = React.useState<string[]>(() => kept("favs", []));
  // "Notify me": the chargers this driver asked to be told about (kept on the server for 12 hours)
  const [tell, setTell] = React.useState<string[]>([]);
  const [explained, setExplained] = React.useState(() => ({ rough: false, notify: false, ...kept("explained", {}), location: kept("explained", { location: false }).location, tap: true }));
  const [limitStops, setLimitStops] = React.useState(true);
  const [here, setHere] = React.useState<Here | null>(null);
  // road distances from Ola Maps for the chargers on the screen, for the place they were asked from (about 500 m)
  const [roads, setRoads] = React.useState<{ from: string; km: Record<string, number>; min: Record<string, number> }>({ from: "", km: {}, min: {} });
  const roadAsked = React.useRef(new Set<string>());
  const [missed, setMissed] = React.useState<string | null>(null);
  const [inPay, setInPay] = React.useState(false);
  const [watch, setWatch] = React.useState<string | null>(null);
  const [payView, setPayView] = React.useState<PayView | null>(null);
  const [ask, setAsk] = React.useState<Ask | null>(null);
  React.useEffect(() => keep("car", carAt), [carAt]);
  React.useEffect(() => keep("favs", favs), [favs]);
  React.useEffect(() => keep("explained", explained), [explained]);

  const forget = () => {
    dropList();
    setSession("out");
    setProfile(null);
    setHistory(NO_HISTORY);
    setMine([]);
    setLedger([]);
    setFamily(null);
    setCarList([]);
    setBookList([]);
    setReportList([]);
    setViews({});
    setTimes({});
    setRun(null);
    setLastId(null);
  };
  // notifications: once allowed, the phone's address is told to the server again at every start (it can change)
  React.useEffect(() => {
    if (Platform.OS !== "web" && session === "in") void pushAgain();
  }, [session]);
  // requests for access to private chargers that wait for an owner (the pill on the map), and a number that grows with each answer
  const [asks, setAsks] = React.useState<MyAsk[]>([]);
  const [answered, setAnswered] = React.useState(0);
  const loadAsks = async () => {
    const r = await send<{ asks: MyAsk[] }>("asks");
    if (r.ok) setAsks(r.data.asks);
  };
  // an owner answered (or the request ran out) while the app is open: the chargers and the requests are read again
  const heard = React.useEffectEvent((kind: string) => {
    // a car left plugged in: show the charger as it is now
    if (kind === "car_idle" || kind === "car_idle_site") return void loadChargers();
    if (kind !== "access_answer" && kind !== "access_given") return;
    setAnswered((n) => n + 1);
    void loadAsks();
    void loadChargers();
  });
  React.useEffect(() => (session === "in" ? onNotice(heard) : undefined), [session]);
  // one phone at a time: whenever the app comes back, the server is asked whether this phone's sign-in still counts
  React.useEffect(() => {
    if (!SERVER || Platform.OS === "web" || session !== "in") return;
    let gone = false;
    const check = () =>
      void import("../server/one-phone")
        .then((m) => m.stillSignedIn())
        .then((still) => {
          if (still !== false || gone) return;
          gone = true;
          forget();
          setAsk({ step: "phone" });
          say("You were signed out", "Your account was signed in on another phone. It can be used on one phone at a time. Sign in again to use it here.");
        });
    check();
    const sub = AppState.addEventListener("change", (x) => x === "active" && check());
    return () => sub.remove();
  }, [session]);
  const send = async <T = Record<string, unknown>>(path: string, body?: unknown, method?: "DELETE"): Promise<Answer<T>> => {
    const r = await call<T>(path, body, method);
    if (r.data.signedOut) forget();
    return r;
  };

  // ---- reading
  const loadChargers = async (at: Here | null = here) => {
    // about 100 m is exact enough to put the nearest first; the distances are worked out here
    const r = await call<{ chargers: WireFound[] }>(`find${at ? `?lat=${at.lat.toFixed(3)}&lng=${at.lng.toFixed(3)}` : ""}`);
    if (r.ok) {
      const v = { list: r.data.chargers, at: Date.now() };
      setFound(v);
      saveList(v);
    }
    return r.ok;
  };
  const see = async (id: string) => {
    const r = await send<WireView>(`view?equipment=${id}`);
    if (r.ok) setViews((x) => ({ ...x, [id]: { v: r.data, at: Date.now() } }));
    if (r.ok && r.data.open) setRun({ id, session: r.data.open.session_id, v: r.data });
    return r;
  };
  const loadHistory = async () => {
    const r = await send<WireHistory>("history");
    if (r.ok) setHistory(r.data);
    return r.ok ? r.data : null;
  };
  const loadMoney = async () => {
    const [p, w] = await Promise.all([send<WireProfile>("profile"), send<{ entries: WireEntry[] }>("wallet")]);
    if (p.ok) setProfile(p.data);
    if (w.ok) setLedger(w.data.entries);
  };
  const loadRatings = async () => {
    const r = await send<{ reviews: WireReview[] }>("reviews");
    if (r.ok) setMine(r.data.reviews);
  };
  const loadBookings = async () => {
    const r = await send<{ bookings: WireBooking[] }>("bookings");
    if (r.ok) setBookList(r.data.bookings);
    return r.ok ? r.data.bookings : null;
  };
  const loadReports = async () => {
    const r = await send<{ reports: WireReport[] }>("reports");
    if (r.ok) setReportList(r.data.reports);
  };
  /** Everything of this driver; false when it could not be read. Signed out is an answer, too. */
  const loadMine = async () => {
    // all at once: what the first screen needs is waited for, the rest (bookings, ratings, reports, wallet) comes in behind it
    const later = Promise.all([loadBookings(), loadRatings(), loadReports(), loadMoney(), loadAsks()]);
    const [p, cars, fam, past] = await Promise.all([call<WireProfile>("profile"), send<{ cars: WireCar[] }>("cars"), send<WireFamily>("family"), loadHistory()]);
    if (p.status === 401) {
      forget();
      return true;
    }
    if (!p.ok) return false;
    if (cars.ok) setCarList(cars.data.cars);
    if (fam.ok) setFamily(fam.data);
    const open = past?.charges.find((x) => !x.ended_at);
    if (open) await see(open.equipment_id);
    setProfile(p.data);
    setSession("in");
    void later;
    return true;
  };
  const reload = async () => {
    setTrouble(false);
    const [a, b] = await Promise.all([loadChargers(), loadMine()]);
    setTrouble(!a || !b);
  };
  const first = React.useEffectEvent(() => {
    void reload();
    if (!__DEV__) void worker();
  });
  React.useEffect(() => first(), []);
  // back online after the first load could not finish (no internet when the app opened): load again, so the app carries on by itself
  const backOnline = React.useEffectEvent(() => {
    if (trouble || session === "?") void reload();
  });
  React.useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = addNetworkStateListener((n) => {
      if (n.isConnected && n.isInternetReachable !== false) backOnline();
    });
    return () => sub.remove();
  }, []);

  // the nearest first, once it is known where this is, and again after some kilometres
  const asked = React.useRef<Here | null>(null);
  const moved = React.useEffectEvent((h: Here) => {
    if (asked.current && kmBetween(asked.current, h) < 2) return;
    asked.current = h;
    void loadChargers(h);
  });
  React.useEffect(() => {
    if (here) moved(here);
  }, [here]);

  // just signed in: the chargers this driver may see are read again at once (private ones, test sites)
  const was = React.useRef(session);
  const signedIn = React.useEffectEvent(() => void loadChargers());
  React.useEffect(() => {
    if (session === "in" && was.current === "out") signedIn();
    was.current = session;
  }, [session]);
  React.useEffect(() => {
    if (session !== "in") return setTell([]);
    void call<{ chargers: string[] }>("watch").then((r) => r.ok && setTell(r.data.chargers ?? []));
  }, [session]);
  const tellMe = (id: string) => {
    const on = !tell.includes(id);
    setTell((x) => (on ? [...x, id] : x.filter((y) => y !== id)));
    void call<{ chargers: string[] }>("watch", { charger: id, on }).then((r) => {
      if (r.ok) return setTell(r.data.chargers ?? []);
      setTell((x) => (on ? x.filter((y) => y !== id) : [...x, id]));
      say("The alert was not set", r.data.error ?? "Please try again.");
    });
  };

  useEvery(FAR, found !== null, "map", () => {
    void loadChargers();
    if (reportList.some((r) => r.state === "sent")) void loadReports();
  });

  // ---- what the screens show
  const chargers = React.useMemo(() => {
    const at = found?.at ?? 0;
    const list = (found?.list ?? []).map((w): Charger => {
      const c = toCharger(w, at, PHOTOS);
      const x = views[c.id];
      if (!x) return c;
      const y = withView(c, x.v, x.at);
      // the list is newer: only what this driver has there is taken from the charger's own page
      return x.at >= at ? y : { ...y, state: c.state, plugged: c.plugged, why: c.why, freeInMin: c.freeInMin, down: c.down, back: c.back, update: c.update, taken: c.taken };
    });
    const more = Object.entries(views).flatMap(([id, x]) => (list.some((c) => c.id === id) ? [] : [viewCharger(x.v, x.at, PHOTOS)]));
    return [...list, ...more].map((c) => (c.siteId && reviews[c.siteId] ? { ...c, reviews: reviews[c.siteId] } : c));
  }, [found, views, reviews]);
  const cars = React.useMemo(() => carList.map(toCar), [carList]);
  const car = cars.find((v) => v.id === carAt) ?? cars[0] ?? null;
  const charges = React.useMemo(() => toCharges(history, chargers, mine), [history, chargers, mine]);
  const bookings = React.useMemo(() => bookList.map((b) => toBooking(b, chargers, cars)), [bookList, chargers, cars]);
  const reports = React.useMemo(() => reportList.map(toReport), [reportList]);
  const entries = React.useMemo(() => ledger.map(toEntry), [ledger]);
  const members = React.useMemo(() => (family?.members ?? []).map(toMember), [family]);
  const live = React.useMemo(() => (run ? liveOf(run.v, chargers.find((c) => c.id === run.id) ?? viewCharger(run.v, 0, PHOTOS), car ?? undefined) : null), [run, chargers, car]);
  const last: Charge | null = charges.find((x) => x.id === lastId) ?? null;
  const limits = profile ? limitsOf(profile) : NO_LIMITS;
  const used = profile ? usedIn(profile) : { day: 0, week: 0, month: 0 };
  const soon = upcoming(bookings)[0];

  // ---- a charger somebody stands at, or the charge that runs
  const tries = React.useRef(0);
  const look4 = run?.id ?? watch;
  const busy = React.useRef(false);
  const close = async () => {
    if (!look4 || busy.current) return;
    busy.current = true;
    try {
      const r = await see(look4);
      if (!r.ok || r.data.open || run?.id !== look4) return;
      // the charge is over: its receipt is written a moment later
      const done = (await loadHistory())?.charges.find((x) => x.id === run.session && x.ended_at);
      if (!done && ++tries.current < 5) return;
      tries.current = 0;
      setRun(null);
      setLastId(done ? run.session : null);
      void loadMoney();
      void loadBookings();
    } finally {
      busy.current = false;
    }
  };
  // standing at a charger: at a sample one a pretend car plugs in for test accounts, then it is seen at once
  const stand = React.useEffectEvent(async (id: string) => {
    await send("here", { id });
    void see(id);
  });
  React.useEffect(() => {
    if (watch && !run && session === "in") void stand(watch);
  }, [watch]);
  const atOnce = React.useEffectEvent(() => void close());
  React.useEffect(() => {
    if (look4) atOnce();
  }, [look4]);
  useEvery(CLOSE, !!look4 && session === "in", look4 ?? "", () => void close());

  const capOf = (c: Charger, free: boolean): { kwh: number; text: string; why: Why } | null => {
    const now = Date.now();
    const next = c.taken && !c.taken.mine && c.taken.start > now ? c.taken : nextTaken(times[c.id] ?? [], now);
    const byTime = next && c.kw ? { why: "booking" as const, kwh: kwhUntil(c.kw, now, next.start), text: `Taken by others from ${clockText(next.start)}: up to ${kwhUntil(c.kw, now, next.start)} kWh.` } : null;
    const left = free ? null : leftOf(limits, used);
    const byLimit = left === null ? null : { why: "limit" as const, kwh: left, text: left > 0 ? `Your own limit leaves ${left} kWh.` : "Your own limit is used up." };
    return byLimit && (!byTime || byLimit.kwh < byTime.kwh) ? byLimit : byTime;
  };

  // ---- paying and starting
  const open = async (r: { payment_session_id: string; mode: Mode; order_id: string }, by: PayKey, off?: AbortSignal): Promise<string | null> => {
    const v = await openPayment(r.payment_session_id, r.mode, by);
    if (off?.aborted) return "";
    if ("error" in v) return v.error;
    setPayView(v);
    const e = await settled(r.order_id, off);
    setPayView(null);
    return e;
  };
  const pay = async ({ c, amount, by, order }: { c: Charger; amount: number; by: PayKey; order?: string }, off?: AbortSignal): Promise<Paid> => {
    if (order) {
      const e = await settled(order, off);
      if (e !== null) return { error: e };
    } else {
      const r = await send<{ order_id: string; payment_session_id: string; mode: Mode; test?: boolean }>("pay", { equipment: c.id, amount });
      if (off?.aborted) return OFF;
      if (!r.ok) return { error: errorOf(r, "The payment could not be started. Try again.") };
      const e = r.data.test ? null : await open(r.data, by, off);
      if (e !== null) return { error: e };
    }
    const v = await see(c.id);
    const p = v.ok ? v.data.unused_payment : null;
    if (off?.aborted) return OFF;
    if (!p) return { error: v.ok && v.data.open ? "" : "Your payment is in, but this charger cannot be read right now. If it is not used, it goes back to you by itself." };
    return { job: { by, paid: Number(p.amount), kwh: Number(p.kwh_bought), payment: p.id } };
  };
  const begin = async (c: Charger, job: Job, off?: AbortSignal): Promise<string | null> => {
    const source = job.by === "wallet" || job.by === "family" ? "wallet" : job.by === "bill" ? "access" : job.by === "free" ? (c.free?.from ?? "free") : "paid";
    const r = await send<{ queued?: boolean }>("start", { equipment: c.id, source, payment: job.payment, kwh: source === "wallet" || source === "free" ? (job.kwh ?? undefined) : undefined, from_owner: job.by === "family" });
    if (off?.aborted) return "";
    if (!r.ok) return errorOf(r, "The charger did not answer.");
    setLastId(null);
    for (let i = 0; i < 20; i++) {
      const v = await see(c.id);
      if (off?.aborted) return "";
      if (v.ok && v.data.open) {
        void loadBookings();
        return null;
      }
      if (!(await wait(2000, off))) return "";
    }
    return r.data.queued ? "The charger has no connection right now. It starts by itself as soon as it is back." : "The charger did not start.";
  };
  const stop = async () => {
    if (!run) return null;
    const r = await send("stop", { equipment: run.id });
    if (!r.ok) return errorOf(r, "It could not be stopped right now. Try again, or stop it at the charger.");
    void close();
    return null;
  };

  // ---- bookings
  const loadTimes = async (id: string) => {
    if (session !== "in") return;
    const r = await send<{ taken: { from: string; to: string; mine: boolean }[] }>(`bookings?equipment=${id}`);
    if (r.ok) setTimes((x) => ({ ...x, [id]: r.data.taken.filter((t) => !t.mine).map((t) => ({ start: Date.parse(t.from), end: Date.parse(t.to) })) }));
  };
  const saveBooking = async (c: string, v: Vehicle, span: Span, move?: string): Promise<{ id: string } | { error: string }> => {
    const r = await send<{ id: string; bookings: WireBooking[]; lost?: boolean }>("bookings", { equipment: c, car: v.id, start: new Date(span.start).toISOString(), minutes: Math.round((span.end - span.start) / 60_000), move });
    if (r.ok) {
      setBookList(r.data.bookings);
      return { id: r.data.id };
    }
    // somebody was faster: show the times as they are now
    void loadTimes(c);
    if (r.data.lost) void loadBookings();
    return { error: errorOf(r, "This time could not be booked. Try another one.") };
  };
  // Nobody started within 10 minutes of the booked time: the server cancels the booking, and the screen says so.
  const late = React.useEffectEvent(async (id: string) => {
    const now = await loadBookings();
    if (now?.find((b) => b.id === id)?.state === "missed") setMissed(id);
  });
  const soonId = soon?.id;
  const soonEnd = soon && holdEnd(soon);
  React.useEffect(() => {
    if (!soonId || !soonEnd || inPay || run) return;
    const t = setTimeout(() => void late(soonId), Math.max(0, soonEnd - Date.now()) + 2000);
    return () => clearTimeout(t);
  }, [soonId, soonEnd, inPay, run]);

  // ---- the account
  const saveProfile = async (p: Record<string, unknown>): Promise<string | null> => {
    const r = await send("profile", p);
    if (!r.ok) return errorOf(r, "That could not be saved. Try again.");
    await loadMoney();
    return null;
  };
  const saveCars = async (body: Record<string, unknown>) => {
    const r = await send<{ cars: WireCar[] }>("cars", body);
    if (r.ok) setCarList(r.data.cars);
    return r;
  };
  const saveFamily = async (body: Record<string, unknown>) => {
    const r = await send<WireFamily>("family", body);
    if (r.ok) setFamily(r.data);
    return r;
  };
  const saveReport = async (body: Record<string, unknown>) => {
    const r = await send<{ id: string; reports: WireReport[] }>("reports", body);
    if (r.ok) setReportList(r.data.reports);
    return r;
  };
  const addReport = async (problem: Problem, text: string, charge?: string, files: Pick[] = []): Promise<{ id: string; no: string } | { error: string }> => {
    const x = charges.find((y) => y.id === charge);
    const about = !x ? {} : x.why !== "nostart" ? { session: x.id } : chargers.some((c) => c.id === x.c.id) ? { equipment: x.c.id } : {};
    const r = await saveReport({ problem, text, files, ...about });
    const made = r.ok && r.data.reports.find((y) => y.id === r.data.id);
    return made ? { id: made.id, no: String(made.no) } : { error: errorOf(r, "Your report could not be sent. Try again.") };
  };
  const signOut = async () => {
    // first, while still signed in: this phone gets no more of this person's notifications
    await pushOff();
    await call("sign-out", {});
    forget();
    setTyped("");
    setAsk({ step: "phone" });
    void loadChargers();
  };
  const saveMember = async (m: Omit<Member, "id" | "used"> & { id?: string }, more = 0): Promise<string | null> => {
    const r = await saveFamily({
      phone: `+91${m.phone}`,
      name: m.name,
      daily_kwh: m.day,
      weekly_kwh: m.week,
      monthly_kwh: m.month,
      hours_from: m.hours && hhmm(m.hours.from),
      hours_to: m.hours && hhmm(m.hours.to),
      carry_forward: m.carry,
    });
    if (!r.ok) return errorOf(r);
    const id = r.data.members.find((x) => ten(x.phone) === m.phone)?.id;
    if (!more || !id) return null;
    const x = await saveFamily({ extra: id, kwh: more });
    return x.ok ? null : errorOf(x);
  };

  /** A charger with what this driver has there now, or what is wrong. */
  const look = async (id: string): Promise<Charger | string> => {
    const known = chargers.find((c) => c.id === id);
    if (session !== "in") return known ?? "Sign in first. Then we look if your number can charge here.";
    const r = await see(id);
    if (!r.ok) return known ?? errorOf(r, "We do not know this charger.");
    const now = Date.now();
    return known ? withView(known, r.data, now) : viewCharger(r.data, now, PHOTOS);
  };
  /** A private charger this number may not use, read from the server. */
  /** A private charger this number may not use; "allowed" once it may, null when it is not known. */
  const privateCharger = async (id: string): Promise<PrivateCharger | "allowed" | null> => {
    const r = await send<{ charger: (Omit<PrivateCharger, "asked"> & { allowed: boolean; asked: { id: string; kwh: number; amount: number | null; at: string } | null }) | null }>(`private?key=${encodeURIComponent(id)}`);
    const c = r.ok ? r.data.charger : null;
    if (!c) return null;
    if (c.allowed) return "allowed";
    const n = (v: unknown) => (v == null ? null : Number(v));
    return { id: c.id, name: c.name, site: c.site, area: c.area, current: c.current, kw: Number(c.kw), price: Number(c.price), lat: n(c.lat), lng: n(c.lng), asked: c.asked ? { id: c.asked.id, kwh: Number(c.asked.kwh), amount: n(c.asked.amount), at: Date.parse(c.asked.at) } : null, last: c.last ?? null };
  };
  const askAccess = async (id: string, kwh: number, amount: number | null, note: string): Promise<{ id: string } | { error: string }> => {
    const r = await send<{ id: string }>("ask", { id, kwh, amount, note });
    if (!r.ok) return { error: errorOf(r, "The request could not be sent. Try again.") };
    void loadAsks();
    return { id: r.data.id };
  };
  const cancelAsk = async (id: string): Promise<string | null> => {
    const r = await send("cancelask", { id });
    void loadAsks();
    return r.ok ? null : errorOf(r);
  };
  const scan = async (text: string): Promise<Scanned> => {
    const code = readCode(text);
    if (!code) return { kind: "other" };
    const key = code.key.toLowerCase();
    const unknown: Scanned = { kind: session === "in" ? "unknown" : "signin" };
    // not one this driver sees: a private charger they are not on the list of?
    const no = async (): Promise<Scanned> => {
      if (session !== "in") return unknown;
      const p = await privateCharger(key);
      return p && p !== "allowed" ? { kind: "private", id: p.id } : unknown;
    };
    if (code.site) {
      const list = chargers.filter((c) => c.siteId === key);
      return list.length ? { kind: "site", list } : no();
    }
    const c = chargers.find((x) => x.id === key || x.code === key);
    if (c) return { kind: "charger", c };
    if (UUID.test(key)) {
      const x = await look(key);
      return typeof x === "string" ? no() : { kind: "charger", c: x };
    }
    const r = await call<{ chargers: WireFound[] }>(`find?q=${encodeURIComponent(key)}`);
    const w = r.ok ? r.data.chargers.find((x) => x.info?.code === key) : undefined;
    if (!w) return no();
    setFound((f) => ({ at: f?.at ?? Date.now(), list: [...(f?.list ?? []), w] }));
    return { kind: "charger", c: toCharger(w, Date.now(), PHOTOS) };
  };

  const wallet = profile?.wallet;
  return {
    // who it is
    signedIn: session === "in",
    /** it is known whether somebody is signed in (the saved sign-in was read) */
    signKnown: session !== "?",
    setSignedIn: none,
    phone: profile ? ten(profile.driver.phone) : typed,
    setPhone: setTyped,
    sendCode: () => sendSms(typed),
    checkCode: async (code) => {
      const e = await signIn(typed, code);
      if (e) return e;
      const ok = await loadMine();
      void loadChargers();
      return ok ? null : "You are signed in, but your account could not be read. Check your internet and try again.";
    },
    name: profile?.driver.name ?? "",
    setName: none,
    email: profile?.driver.email ?? "",
    setEmail: none,
    saveYou: (name, email) => saveProfile({ name, email }),
    /** the number was changed and proved: load the profile again */
    phoneChanged: async (_ten: string) => void (await loadMoney()),
    signOut,
    deleteAccount: async () => {
      const r = await saveReport({ problem: "other", text: "Please delete my account and everything you keep about me." });
      return r.ok ? null : errorOf(r, "Your request could not be sent. Try again, or call us.");
    },
    cars,
    car,
    addCar: async (v) => {
      const name = carName(v);
      const there = cars.find((x) => carName(x).toLowerCase() === name.toLowerCase());
      if (there) {
        setCarAt(there.id ?? "");
        if (v.plate && v.plate !== there.plate) {
          const p = await saveCars({ id: there.id, plate: v.plate });
          if (!p.ok) return errorOf(p, "The number plate could not be saved. Try again.");
        }
        return null;
      }
      const r = await saveCars({ name, battery_kwh: v.kwh, plate: v.plate ?? null });
      if (!r.ok) return errorOf(r, "The car could not be saved. Try again.");
      setCarAt(r.data.cars.findLast((x) => x.name === name)?.id ?? "");
      return null;
    },
    pickCar: (v) => setCarAt(v.id ?? ""),
    setPlate: async (v, plate) => {
      const r = await saveCars({ id: v.id, plate });
      return r.ok ? null : errorOf(r, "The number plate could not be saved. Try again.");
    },
    removeCar: async (v) => {
      const r = await saveCars({ remove: v.id });
      return r.ok ? null : errorOf(r, "The car could not be removed. Try again.");
    },

    // the chargers
    ready: trouble || (session !== "?" && found !== null),
    trouble,
    chargers,
    reload,
    near: (h) => {
      const list = chargers.filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng));
      return list.length ? bestAt(list, nearest(h, list)).id : "";
    },
    look,
    scan,
    privateCharger,
    askAccess,
    cancelAsk,
    asks,
    answered,
    loadTimes: (id) => void loadTimes(id),
    loadReviews: (id) => {
      const site = chargers.find((c) => c.id === id)?.siteId;
      if (!site || reviews[site]) return;
      void call<{ reviews: Parameters<typeof toReview>[0][] }>(`reviews?site=${site}`).then((r) => r.ok && setReviews((x) => ({ ...x, [site]: r.data.reviews.map((y) => toReview(y, Date.now())) })));
    },
    here,
    setHere,
    km: (c) => (here && roads.from === spot(here) && roads.km[c.id] !== undefined ? roads.km[c.id] : kmTo(here, c)),
    drive: (c) => (here && roads.from === spot(here) ? roads.min[c.id] : undefined),
    roadsFor: (list) => {
      if (!here || !SERVER) return;
      const from = spot(here);
      const want = list.filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng) && !roadAsked.current.has(`${from}:${c.id}`)).slice(0, 10);
      if (!want.length) return;
      want.forEach((c) => roadAsked.current.add(`${from}:${c.id}`));
      void call<{ roads: { id: string; km: number; min: number | null }[] }>("distance", { from: { lat: here.lat, lng: here.lng }, to: want.map((c) => ({ id: c.id, lat: c.lat, lng: c.lng })) }).then((r) => {
        if (!r.ok || !r.data.roads?.length) return;
        const same = (x: { from: string }) => x.from === from;
        setRoads((x) => ({
          from,
          km: { ...(same(x) ? x.km : {}), ...Object.fromEntries(r.data.roads.map((y) => [y.id, y.km])) },
          min: { ...(same(x) ? x.min : {}), ...Object.fromEntries(r.data.roads.filter((y) => y.min).map((y) => [y.id, y.min as number])) },
        }));
      });
    },
    favs,
    fav: (id) => setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id])),
    tell,
    tellMe,

    // bookings
    bookings,
    soon,
    book: (c, v, span) => saveBooking(c.id, v, span),
    moveBooking: async (id, span) => {
      const b = bookings.find((x) => x.id === id);
      return b ? saveBooking(b.c.id, b.car, span, id) : { error: "This booking was not found." };
    },
    cancelBooking: async (id) => {
      const r = await send<{ bookings: WireBooking[] }>("bookings", { cancel: id });
      if (r.ok) setBookList(r.data.bookings);
      return r.ok ? null : errorOf(r, "The booking could not be cancelled. Try again.");
    },
    takenAt: (c) => times[c.id] ?? [],
    ownAt: (c: Charger, v: Vehicle | null, except?: string): Booking[] => upcoming(bookings).filter((b) => b.id !== except && (b.c.id === c.id || (!!v && b.car.id === v.id))),
    missed,
    setMissed,
    setInPay,

    // a charge
    setWatch,
    plugged: !!watch && views[watch]?.v.availability === "plugged",
    setPlugged: none,
    pay,
    payView,
    begin,
    charges,
    live,
    last,
    start: none,
    stop,
    // what was paid goes back by itself
    notStarted: () => void loadHistory(),
    rate: (id, stars, review) => {
      setMine((x) => [...x.filter((y) => y.session_id !== id), { session_id: id, stars, text: review?.trim() || null }]);
      void send("reviews", { session: id, stars, text: review?.trim() ?? "" }).then((r) => {
        if (r.ok) return;
        void loadRatings();
        say("Your rating was not saved", errorOf(r));
      });
    },
    // a review of a place, without a charge there
    review: async (charger: string, stars: number, text?: string) => {
      const r = await send("reviews", { charger, stars, text: text?.trim() ?? "" });
      if (!r.ok) say("Your review was not saved", errorOf(r));
      return r.ok;
    },
    capOf,

    // money
    balance: wallet?.balance ?? 0,
    held: wallet?.held ?? 0,
    spendable: wallet?.available ?? 0,
    walletTest: wallet?.live === false,
    entries,
    topUp: async (amount, by, off, order) => {
      let e: string | null = null;
      if (order) e = await settled(order, off);
      else {
        const r = await send<{ order_id: string; payment_session_id: string; mode: Mode; test?: boolean }>("topup", { amount, back: "/money" });
        if (off?.aborted) return "";
        if (!r.ok) return errorOf(r, "The payment could not be started. Try again.");
        if (!r.data.test) e = await open(r.data, by, off);
      }
      if (e === null) await loadMoney();
      return e;
    },
    takeOut: async (amount) => {
      const r = await send("wallet", { withdraw: amount });
      if (!r.ok) return errorOf(r, "The money could not be taken out. Try again.");
      await loadMoney();
      return null;
    },
    auto: profile ? autoOf(profile) : AUTO_OFF,
    autoOn: async (below, topup, app, off) => {
      const r = await send<{ subscription_id: string | null; apps: Apps | null; url: string | null }>("mandate", { below, topup, max_amount: topup });
      if (off?.aborted) return "";
      if (!r.ok) return errorOf(r);
      // kept, but there is nothing to approve yet: it waits for the bank's approval page
      if (!r.data.subscription_id || !r.data.apps) {
        await loadMoney();
        return null;
      }
      if (onPhone()) setPayView(openApp(r.data.apps, app));
      else if (r.data.url) setPayView({ links: [{ name: "Open the page to approve it", url: r.data.url }] });
      const e = await approved(r.data.subscription_id, off);
      setPayView(null);
      if (e === null) await loadMoney();
      return e;
    },
    autoOff: async () => {
      const r = await send("mandate", undefined, "DELETE");
      if (!r.ok) return errorOf(r, "AutoPay could not be switched off. Try again.");
      await loadMoney();
      return null;
    },

    // limits, and who else charges on this account
    limits,
    saveLimits: (l: Limits) => saveProfile({ my_daily_kwh: l.day, my_weekly_kwh: l.week, my_monthly_kwh: l.month }),
    limitStops,
    setLimitStops,
    used,
    members,
    saveMember,
    removeMember: async (id) => {
      const r = await saveFamily({ remove: id });
      return r.ok ? null : errorOf(r);
    },
    memberOf: family?.member_of ? { name: family.member_of.owner_name ?? "your family", phone: family.member_of.owner_phone } : null,
    leaveFamily: async () => {
      const r = await saveFamily({ leave: true });
      return r.ok ? null : errorOf(r);
    },

    // WayTara and this browser
    reports,
    addReport,
    writeReport: async (id, text, files = []) => {
      const r = await saveReport({ write: id, text, files });
      return r.ok ? null : errorOf(r);
    },
    rateReport: async (id, stars, text) => {
      const r = await saveReport({ rate: id, stars, text: text ?? "" });
      return r.ok ? null : errorOf(r);
    },
    closeReport: async (id) => {
      const r = await saveReport({ close: id });
      return r.ok ? null : errorOf(r);
    },
    readReport: (id) => {
      if (reportList.some((r) => r.id === id && !r.seen)) void saveReport({ read: id });
    },
    notices: ALL_ON,
    setNotices: none,
    explained,
    setExplained,
    tap: TAP_OFF,
    setTap: none,
    ask,
    setAsk,
    allowNotices: pushOn,

    // design only
    tryBooking: none,
    tryAuto: none,
    tryBreak: none,
    payFails: false,
    setPayFails: none,
    startFails: false,
    setStartFails: none,
  };
}
