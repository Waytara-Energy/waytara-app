import * as React from "react";
import { BackHandler, Linking, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { ArrowLeft, ArrowRight, Clock, LocateFixed, ScanQrCode } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChargeMap from "@/map/map";
import { AllowanceStep, AmountStep, PaidStep } from "@/screens/amount";
import { AskLocation, AskNotify } from "@/screens/ask";
import { BookedStep, BookingPill, BookingStep, BookStep, MissedStep } from "@/screens/book";
import { byUse, ChargersStep, firstOf, places } from "@/screens/chargers";
import { ChargingStep, DoneStep } from "@/screens/charging";
import { DetailCard } from "@/screens/detail";
import { FIRST, PayingStep, payingText, PayStep } from "@/screens/pay";
import { TopUpStep } from "@/screens/topup";
import { CodeStep, PhoneStep, YouStep } from "@/screens/sign-in";
import { TapNewStep, TapStep } from "@/screens/tap";
import { NoStartStep, StartingStep, WaitStep } from "@/screens/start";
import { NoChargers, NoInternet, NoLocation, Widening } from "@/screens/trouble";
import { useHeading } from "@/ui/heading";
import { NeedleIcon } from "@/ui/needle";
import { VehicleStep } from "@/screens/vehicle";
import { BOOKINGS_MAX, MIN, upcoming } from "@/data/booking";
import { type Charger, kmText, kwhFor, payPrice, placeText } from "@/data/chargers";
import { gstPct, taxOf, withGst } from "@/data/money";
import type { PrivateCharger } from "@/data/scan";
import { AskWaitStep, asCharger, PrivateStep } from "@/screens/private";
import { CLOSE_ZOOM, kmBetween, ROUGH, zoomFor, type Here } from "@/data/here";
import { LIVE } from "@/data/live/on";
import { call } from "@/data/live/api";
import { SAMPLE_CAR } from "@/data/sample";
import { TAP_OFF, tapJob } from "@/data/tap";
import { emailOk, nameOk } from "@/data/person";
import { carName } from "@/data/vehicles";
import { STEPS, useStore, type Job, type Paid, type PayKey, type Step } from "@/data/store";
import { Circle, Press } from "@/ui/buttons";
import { BlurTarget, Glass } from "@/ui/glass";
import { haptic } from "@/ui/haptics";
import { Header } from "@/ui/header";
import { allowed, locate, useFollow } from "@/ui/locate";
import { MorphCard } from "@/ui/morph-card";
import { useSave } from "@/ui/save";
import { offer, say } from "@/ui/say";
import { T } from "@/ui/text";
import { bgAlpha, color, theme, edge as cardEdge, margin, size, space, spring, widest } from "@/ui/tokens";

// The whole flow over one map: sign in, code, details and vehicle (first time, both required), finding, chargers, amount, payment, charging, finished. One glass
// card changes from step to step. A charger in full slides over it; search, profile, wallet and history are pages of their own.
// What it shows comes from the store: sample data in the phone app, the real chargers on the website.

/** Steps where a charger is chosen: the map shows it. */
const CHOSEN: Step[] = ["chargers", "tap", "tapnew", "amount", "allowance", "pay", "paying", "starting", "nostart", "asknotify", "charging", "done", "book", "booked", "booking", "missed"];
/** Before anything is chosen: all chargers are shown behind the card. The map can be moved and zoomed, but nothing can be pressed on it. */
const LOOK: Step[] = ["phone", "code", "you", "vehicle", "asklocation"];
/** Steps where somebody stands at the charger: it is asked again and again if the car is plugged in. */
const THERE: Step[] = ["tap", "amount", "allowance", "pay"];
/** Steps where money is on its way or has just been paid: a booking is not cancelled meanwhile. */
const IN_PAY: Step[] = ["paying", "starting", "nostart"];
/** Steps under the reminder of the next booking. */
const REMIND: Step[] = ["chargers", "amount", "allowance", "pay"];
const TROUBLE: Step[] = ["nolocation", "nointernet", "empty"];
const BACK: Partial<Record<Step, Step>> = { private: "chargers", askamount: "private", askwait: "chargers", code: "phone", tap: "chargers", tapnew: "chargers", amount: "chargers", allowance: "chargers", pay: "amount", paying: "pay", done: "chargers", book: "chargers", booked: "chargers", booking: "chargers", missed: "chargers" };

/** Looking for chargers takes at least this long, so the radar does not only flash up. */
const LOOKING = LIVE ? 3000 : 2600;
const CHENNAI = { lat: 13.0435, lng: 80.2649 };
const onMap = (x: Charger) => Number.isFinite(x.lat) && Number.isFinite(x.lng);
/** The middle of the chargers, far enough away to see them all. */
function middle(list: Charger[]) {
  const all = list.filter(onMap);
  const at = all.length ? { lat: all.reduce((a, x) => a + x.lat, 0) / all.length, lng: all.reduce((a, x) => a + x.lng, 0) / all.length } : CHENNAI;
  return { ...at, zoom: LIVE ? 11 : 12.6, key: 0 };
}

/** The chargers are looked for this far around the phone, in km: 1.5 first, then 10, then 25. Wider than that, the driver moves the map. */
const REACH = [1.5, 10, 25];
/** how long each circle is shown before the next, wider one */
const WIDEN_MS = 1200;
/** The zoom that shows a circle of `km` across most of the phone's width. */
// the map draws 512-pixel tiles: 78271.5 m per pixel at zoom 0 on the equator
const zoomForKm = (km: number, lat: number, width: number) => Math.log2((78271.52 * Math.cos((lat * Math.PI) / 180) * width * 0.8) / (2000 * km));

// Google Maps, straight into driving directions to the charger
const directions = (c: Charger) => void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${onMap(c) ? `${c.lat},${c.lng}` : encodeURIComponent(`${c.site} ${c.area}`)}&travelmode=driving&dir_action=navigate`);

/** the charger page pops up from a little smaller and fades in, and pops back the same way */
const popIn = () => {
  "worklet";
  return { initialValues: { opacity: 0, transform: [{ scale: 0.92 }] }, animations: { opacity: withTiming(1, { duration: 180 }), transform: [{ scale: withSpring(1, { damping: 22, stiffness: 300, mass: 0.8 }) }] } };
};
const popOut = () => {
  "worklet";
  return { initialValues: { opacity: 1, transform: [{ scale: 1 }] }, animations: { opacity: withTiming(0, { duration: 160 }), transform: [{ scale: withTiming(0.94, { duration: 160 }) }] } };
};

export default function Home() {
  const router = useRouter();
  const s = useStore();
  // development only: ?step=vehicle opens a step directly
  const params = useLocalSearchParams<{ step?: string; open?: string; at?: string }>();
  const dev = __DEV__ && !LIVE && STEPS.includes(params.step as Step) ? (params.step as Step) : null;
  const [step, setStep] = React.useState<Step>(dev ?? (LIVE ? "ready" : "phone"));
  /** the charger that is shown; by its id, because the list gets another order when the phone moves */
  const [sel, setSel] = React.useState<string | null>(() => (__DEV__ && params.at && s.chargers[Number(params.at)]?.id) || null);
  /** a charger another page asked for (search, scan, a booking): on the card even when it is far away */
  const [kept, setKept] = React.useState<string | null>(null);
  /** how far the chargers are looked for (an index of REACH) */
  const [reach, setReach] = React.useState(0);
  const reachKm = REACH[reach];
  // the nearest charger decides at once how wide the list is (1.5, 10 or 25 km); the circle on the map then grows to it by itself
  const nearestKm = React.useMemo(() => (s.here ? Math.min(...s.chargers.filter(onMap).map((x) => kmBetween(s.here as Here, x))) : Infinity), [s.chargers, s.here]);
  const fits = REACH.findIndex((k) => nearestKm <= k);
  // the circle grows only to the nearest charger, but the card still lists every charger within 25 km, nearest first, so swiping goes on to the next ones
  const listKm = fits >= 0 ? REACH[REACH.length - 1] : reachKm;
  const full = React.useMemo(() => {
    const h = s.here;
    if (!h) return s.chargers;
    return s.chargers.filter((x) => (onMap(x) && kmBetween(h, x) <= listKm) || x.id === kept).sort((x, y) => (onMap(x) ? kmBetween(h, x) : 0) - (onMap(y) ? kmBetween(h, y) : 0));
  }, [s.chargers, s.here, listKm, kept]);
  // the card shows the 5 nearest places first; 5 more come in as the driver nears the end (all pins stay on the map)
  const [placesShown, setPlacesShown] = React.useState(5);
  const list = React.useMemo(() => {
    const g = places(full);
    if (g.length <= placesShown) return full;
    const keep = new Set(g.slice(0, placesShown).flat());
    return full.filter((x, i) => keep.has(i) || x.id === sel);
  }, [full, placesShown, sel]);
  const at = Math.max(0, list.findIndex((x) => x.id === sel));
  React.useEffect(() => {
    const g = places(list);
    const gi = g.findIndex((x) => x.includes(at));
    if (gi >= g.length - 2 && g.length < places(full).length) setPlacesShown((n) => Math.max(n, gi + 1) + 5);
  }, [at, list, full]);
  /** the driver went to another place by hand: the map flies there instead of fitting the driver and the charger */
  const byHand = React.useRef(false);
  React.useEffect(() => {
    if (step === "finding") {
      byHand.current = false;
      setPlacesShown(5);
    }
  }, [step]);
  const setAt = (i: number) => {
    picked.current = true;
    byHand.current = true;
    setSel(list[i]?.id ?? null);
  };
  /** the arrows go from place to place, not from charger to charger */
  const step1 = (by: 1 | -1) => {
    const groups = places(list);
    const gi = Math.max(0, groups.findIndex((g) => g.includes(at)));
    setAt(firstOf(list, groups[(gi + by + groups.length) % groups.length]));
  };
  /** somebody chose a charger: it does not change to the nearest one any more */
  const picked = React.useRef(false);
  const [open, setOpen] = React.useState(__DEV__ && params.open === "1");
  // a tap or one swipe up opens the charger over the whole screen at once; one swipe down closes it
  const tall = open;
  const setTall = (t: boolean) => {
    if (!t) setOpen(false);
  };
  // the opened charger is a black page of its own, with no card around it
  const page = open && tall && step === "chargers";
  // over the map the top always fades; on the black page only once it is scrolled
  const fade = useSharedValue(1);
  React.useEffect(() => {
    fade.value = withTiming(page ? 0 : 1, { duration: 180 });
  }, [page, fade]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const [key, setKey] = React.useState(0);
  /** adding money to the wallet, in the card, while paying */
  const [topUp, setTopUp] = React.useState(false);
  React.useEffect(() => {
    if (step !== "pay") setTopUp(false);
  }, [step]);
  /** the map shows where the phone is, until another charger is chosen */
  const [aim, setAim] = React.useState<{ here: Here; at: string | null; t: number } | null>(null);
  const [locating, setLocating] = React.useState(false);
  const [again, setAgain] = React.useState(0);
  const [cardH, setCardH] = React.useState(0);
  const [amount, setAmount] = React.useState("");
  const { plugged, setPlugged } = s;
  const [by, setBy] = React.useState<PayKey>(FIRST);
  /** why the payment or the start did not work */
  const [failed, setFailed] = React.useState("");
  /** a payment that was made on another page: only its answer is waited for */
  const [order, setOrder] = React.useState<string | null>(null);
  /** the code was right: go on with what is known about this driver now */
  const [entered, setEntered] = React.useState(false);
  const [saving, save] = useSave();
  /** pressed Charge or Book before signing in: go there afterwards */
  const [want, setWant] = React.useState<"charge" | "book" | "tap" | null>(null);
  /** the booking that is shown */
  const [shown, setShown] = React.useState<string | null>(null);
  /** it gets another time, in the booking card */
  const [moving, setMoving] = React.useState(false);
  /** paid for, not started yet */
  const [job, setJob] = React.useState<Job | null>(null);
  /** the card before the phone's question was opened by a charge, not by a booking */
  const [askFor, setAskFor] = React.useState<"charge" | "booking">("charge");

  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const top = Math.max(inset.top, margin);
  // above the phone's own bar at the bottom (the gesture line or the buttons), never on it
  const bottom = Math.max(inset.bottom + space.xs, cardEdge);
  const booking = s.bookings.find((b) => b.id === (step === "missed" ? s.missed : shown));
  const c = s.live && step === "charging" ? s.live.c : s.last && step === "done" ? s.last.c : booking && (["booked", "booking", "missed"].includes(step) || (step === "book" && moving)) ? booking.c : (list[at] as Charger | undefined);
  /** where closing something leads: to the charge while one runs */
  const home: Step = s.live ? "charging" : "chargers";
  // a private charger this number may not use: the card says so, takes the amount for a request, and waits for the owner
  const [priv, setPriv] = React.useState<PrivateCharger | null>(null);
  const privStep = (step === "private" || step === "askamount" || step === "askwait") && !!priv;
  const [askBusy, setAskBusy] = React.useState(false);
  const [askErr, setAskErr] = React.useState<string | null>(null);
  const [askNow, setAskNow] = React.useState(() => Date.now());
  const chosen = CHOSEN.includes(step);
  // the amount typed is the energy before tax; the wallet sets aside that with the GST on top
  const paying = c ? withGst(Number(amount) || 0, gstPct(c.gst)) : Number(amount) || 0;

  const devStart = React.useEffectEvent(async () => {
    if (!dev || !c || dev === "phone" || dev === "code") return;
    s.setSignedIn(true);
    s.setPhone("9999900001");
    if (dev !== "you" && dev !== "vehicle") {
      s.setName("Asha Rao");
      s.setEmail("asha@example.com");
      s.addCar(SAMPLE_CAR);
    }
    if (dev === "booked" || dev === "booking") {
      const from = Math.ceil(Date.now() / (30 * MIN)) * 30 * MIN + 60 * MIN;
      const b = await s.book(c, SAMPLE_CAR, { start: from, end: from + 60 * MIN });
      if ("id" in b) setShown(b.id);
    }
    if (dev === "tap") s.setTap({ ...TAP_OFF, on: true });
    if (dev === "missed") s.tryBooking(0);
    if (dev === "charging" || dev === "done") s.start(c, "gpay", 500, 500 / payPrice(c));
    if (dev === "done") setStep("charging");
    if (dev === "starting" || dev === "nostart") setJob({ by: "gpay", paid: 500, kwh: 500 / payPrice(c) });
  });
  React.useEffect(() => void devStart(), []);

  // the website: first it has to be known who this is
  const known = React.useEffectEvent(() => {
    if (step === "ready" && !s.ask && !want) first();
  });
  // with no internet when the app opens, who this is stays unknown: the sign-in is not asked for then (it is kept on the phone); the app goes on
  // as soon as it is back online and the server has answered
  React.useEffect(() => {
    if (LIVE && s.ready && (s.signKnown || !s.trouble)) known();
  }, [s.ready, s.signKnown, s.trouble]);
  // signed out, here or because the server forgot this browser
  const was = React.useRef(false);
  React.useEffect(() => {
    if (LIVE && was.current && !s.signedIn) {
      setOpen(false);
      setStep("phone");
    }
    was.current = s.signedIn;
  }, [s.signedIn]);
  const enterNow = React.useEffectEvent(() => {
    setEntered(false);
    s.setSignedIn(true);
    first();
  });
  React.useEffect(() => {
    if (entered) enterNow();
  }, [entered]);

  const charging = !!s.live;
  /** The chargers are here, or it is clear that they do not come. */
  const found = React.useEffectEvent(() => {
    if (charging) return setStep("charging");
    if (!s.chargers.length) return setStep(s.trouble ? "nointernet" : "empty");
    if (!sel) setSel((s.here && s.near(s.here)) || s.chargers[0].id);
    setStep("chargers");
  });
  const since = React.useRef(0);
  React.useEffect(() => {
    if (step === "finding") since.current = Date.now();
  }, [step]);
  // no waiting card: as soon as the chargers and your position are known (or after 3 s without a position) the nearest charger shows
  const knowHere = !!s.here;
  React.useEffect(() => {
    if (step !== "finding" || !s.ready) return;
    if (knowHere) return found();
    const t = setTimeout(found, Math.max(0, since.current + LOOKING - Date.now()));
    return () => clearTimeout(t);
  }, [step, s.ready, knowHere]);

  // the charger says when the car is plugged in
  const { setWatch, loadTimes, loadReviews } = s;
  const there = c && THERE.includes(step) ? c.id : null;
  React.useEffect(() => setWatch(there), [there, setWatch]);
  const load = React.useEffectEvent((id: string) => (open ? loadReviews(id) : loadTimes(id)));
  const loads = c && (open || step === "book") ? c.id : null;
  React.useEffect(() => {
    if (loads) load(loads);
  }, [loads, open]);

  /** Paid, or free: the charger is told to start. */
  const begin = (j: Job) => {
    setJob(j);
    setFailed("");
    setStep("starting");
  };
  const started = React.useEffectEvent((wrong: string | null) => {
    if (wrong) {
      haptic.bad();
      setFailed(wrong);
      return setStep("nostart");
    }
    if (wrong === null) haptic.good();
    setAskFor("charge");
    setStep(s.explained.notify ? "charging" : "asknotify");
  });
  const starts = React.useEffectEvent((off: AbortSignal) => {
    if (!job || !c) return setStep(home);
    void s.begin(c, job, off).then((wrong) => {
      if (!off.aborted) started(wrong);
    });
  });
  React.useEffect(() => {
    if (step !== "starting") return;
    const off = new AbortController();
    starts(off.signal);
    return () => off.abort();
  }, [step]);

  const paid = React.useEffectEvent((r: Paid) => {
    const back = order;
    setOrder(null);
    if ("job" in r) {
      haptic.good();
      return begin(r.job);
    }
    if (s.live) return setStep("charging");
    if (r.error) haptic.bad();
    setFailed(r.error);
    // it was made on the bank's page, so there is no amount here to try again with
    if (back && r.error) say("Your payment", r.error);
    setStep(back ? home : "pay");
  });
  const pays = React.useEffectEvent((off: AbortSignal) => {
    if (!c) return setStep(home);
    void s.pay({ c, amount: paying, by, order: order ?? undefined }, off).then((r) => {
      if (!off.aborted) paid(r);
    });
  });
  React.useEffect(() => {
    if (step !== "paying") return;
    const off = new AbortController();
    pays(off.signal);
    return () => off.abort();
  }, [step]);

  const setInPay = s.setInPay;
  React.useEffect(() => setInPay(IN_PAY.includes(step)), [step, setInPay]);

  // the 10 minutes went by: say so, unless the driver is busy with another charger
  const late = React.useEffectEvent(() => {
    const b = s.bookings.find((x) => x.id === s.missed);
    if (!b || !s.signedIn || s.live || (["tap", "amount", "allowance", "pay", "paying", "starting", "nostart", "book"].includes(step) && b.c.id !== c?.id)) return;
    setOpen(false);
    setStep("missed");
  });
  React.useEffect(() => late(), [s.missed]);

  // the charge ended by itself, or was stopped
  const over = (step === "charging" || (step === "asknotify" && askFor === "charge")) && !s.live && !!s.last;
  React.useEffect(() => {
    if (!over) return;
    setPlugged(false);
    setStep("done");
  }, [over, setPlugged]);
  // it ended and there is no receipt of it, or it was started from another phone
  const gone = LIVE && step === "charging" && !s.live && !s.last;
  const joined = LIVE && charging && ["ready", "chargers", "tap", "amount", "allowance", "pay"].includes(step);
  React.useEffect(() => {
    if (gone) setStep("chargers");
    else if (joined) setStep("charging");
  }, [gone, joined]);

  // another page asked for a charger or a step
  const asked = React.useEffectEvent(() => {
    const a = s.ask;
    if (!a || !s.ready) return;
    s.setAsk(null);
    setOpen(false);
    if (a.private) {
      const id = a.private;
      void (async () => {
        const p = await s.privateCharger(id);
        // allowed meanwhile: it is one of this driver's chargers now
        if (p === "allowed") {
          await s.reload();
          return s.setAsk({ charger: id, charge: true });
        }
        if (!p) return;
        setPriv(p);
        setAskErr(null);
        setStep(p.asked ? "askwait" : "private");
      })();
      return;
    }
    if (a.charger) {
      const x = s.chargers.find((y) => y.id === a.charger);
      if (!x) return first();
      picked.current = true;
      setKept(x.id);
      setSel(x.id);
      setAim(null);
      // held to the charger while charging: show the charge
      if (s.live && a.tap) return setStep("charging");
      if (s.live) return setOpen(true);
      if (a.order) {
        setOrder(a.order);
        return setStep("paying");
      }
      setStep("chargers");
      // scanned: whoever stands there wants to charge; one that cannot be used now is opened to see why
      if (a.charge && x.state === "free") go(a.tap ? "tap" : "charge", x);
      else if (a.charge) setOpen(true);
    } else if (a.booking) {
      setShown(a.booking);
      setMoving(false);
      setStep("booking");
    } else if (a.step) setStep(a.step);
  });
  React.useEffect(() => asked(), [s.ask, s.ready]);

  // the private charger's card: the nearest charger instead, the request, and the wait for the owner's answer
  const leavePrivate = () => {
    setPriv(null);
    setStep(home);
  };
  const nearest = () => {
    setPriv(null);
    byHand.current = false;
    if (s.here) setSel(s.near(s.here) || sel);
    setKey((k) => k + 1);
    setStep("chargers");
  };
  const sendAsk = async () => {
    if (!priv) return;
    const base = Number(amount) || 0;
    const kwh = kwhFor(base, priv.price);
    const rupee = Math.round(base * (payPrice(priv) / priv.price) * 100) / 100;
    setAskBusy(true);
    setAskErr(null);
    const r = await s.askAccess(priv.id, kwh, rupee, "");
    setAskBusy(false);
    if ("error" in r) return setAskErr(r.error);
    haptic.good();
    setAskNow(Date.now());
    setPriv({ ...priv, asked: { id: r.id, kwh, amount: rupee, at: Date.now() }, last: null });
    setStep("askwait");
  };
  const cancelAsk = async () => {
    if (!priv?.asked) return;
    await s.cancelAsk(priv.asked.id);
    setPriv({ ...priv, asked: null });
    setStep("private");
  };
  // while waiting: asked again every 10 seconds, and at once when a notification about it came; allowed, the charge goes on
  const askCheck = React.useEffectEvent(async () => {
    if (!priv || step !== "askwait") return;
    setAskNow(Date.now());
    const p = await s.privateCharger(priv.id);
    if (p === "allowed") {
      haptic.good();
      await s.reload();
      setPriv(null);
      return s.setAsk({ charger: priv.id, charge: true });
    }
    if (p && !p.asked) {
      setPriv(p);
      setStep("private");
    }
  });
  React.useEffect(() => {
    if (step !== "askwait") return;
    const t = setInterval(() => void askCheck(), 10_000);
    return () => clearInterval(t);
  }, [step]);
  React.useEffect(() => {
    if (step === "askwait") void askCheck();
  }, [s.answered]);

  // set up from the card: go on with it
  const set = step === "tapnew" && s.tap.on;
  React.useEffect(() => {
    if (set) setStep("tap");
  }, [set]);

  // Android's back button goes one step back; on the first step and while charging it leaves the app as usual
  const goBack = React.useEffectEvent(() => {
    if (open) {
      setOpen(false);
      return true;
    }
    const to = BACK[step];
    if (to) setStep(step === "book" && moving ? "booking" : to === "chargers" ? home : to);
    return !!to;
  });
  useFocusEffect(
    React.useCallback(() => {
      const b = BackHandler.addEventListener("hardwareBackPress", () => goBack());
      return () => b.remove();
    }, []),
  );

  const look = LOOK.includes(step);
  /** the "ready" step asks a charger (not the app opening) */
  const asking = React.useRef(false);
  React.useEffect(() => {
    if (step !== "ready") asking.current = false;
  }, [step]);
  // the circle grows by itself (1.5, 10, 25 km) up to the nearest charger; with none within 25 km it grows to 25 km and says so
  const none = step === "chargers" && !!s.here && fits < 0;
  const growing = step === "chargers" && !!s.here && fits >= 0 && reach < fits;
  React.useEffect(() => {
    if (!growing) return;
    const t = setTimeout(() => setReach(reach + 1), WIDEN_MS);
    return () => clearTimeout(t);
  }, [growing, reach]);
  // the timer is not started again when the phone's position moves a little (that comes every second)
  const anyOnMap = Number.isFinite(nearestKm);
  React.useEffect(() => {
    if (!none) return;
    if (!anyOnMap) return setStep("empty");
    const t = setTimeout(() => (reach < REACH.length - 1 ? setReach(reach + 1) : setStep("empty")), WIDEN_MS);
    return () => clearTimeout(t);
  }, [none, reach, anyOnMap]);
  // the circle on the map: while looking, and after it, when none is within 25 km
  const widening = s.here && (step === "finding" || (step === "ready" && !asking.current) || growing || none || step === "empty") ? { lat: s.here.lat, lng: s.here.lng, km: reachKm } : null;
  // none within 25 km: all chargers are on the map, to be found by moving it
  const every = look || step === "empty";
  // one pin per place: the number on it says how many chargers it has; its colour is the best of their states
  const pins = React.useMemo(() => {
    if (privStep && priv && priv.lat !== null && priv.lng !== null) return [{ id: priv.id, lat: priv.lat, lng: priv.lng, state: "off", count: 1, label: `${priv.site}, private charger` } as const];
    if (!chosen && !every) return [];
    const by = new Map<string, Charger[]>();
    for (const x of (every ? s.chargers : full).filter(onMap)) {
      const k = x.siteId ?? x.site;
      by.set(k, [...(by.get(k) ?? []), x]);
    }
    return [...by.values()].map((g) => {
      const x = g.find((y) => y.id === c?.id) ?? g.find((y) => y.state === "free") ?? g[0];
      const state = g.some((y) => y.state === "free") ? "free" : g.some((y) => y.state === "busy") ? "busy" : "off";
      return { id: x.id, lat: x.lat, lng: x.lng, state, count: g.length, label: g.length > 1 ? `${x.site}, ${g.length} chargers` : `${x.site}, ${x.label}` } as const;
    });
  }, [chosen, every, s.chargers, full, c?.id, privStep, priv]);
  const browsing = step === "chargers";
  const all = React.useMemo(() => middle(look ? s.chargers : full), [look, s.chargers, full]);
  // the road distance of the charger on the card and the two either side of it (the ones on the screen), once per 500 m
  const roadKey = list.slice(Math.max(0, at - 1), at + 2).map((x) => x.id).join(",");
  const hereKey = s.here ? `${s.here.lat.toFixed(3)},${s.here.lng.toFixed(3)}` : "";
  React.useEffect(() => {
    if (hereKey && roadKey) s.roadsFor(list.slice(Math.max(0, at - 1), at + 2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roadKey, hereKey]);
  const onMe = browsing && aim?.at === sel ? aim.here : null;
  const [lat, lng] = c && onMap(c) ? [c.lat, c.lng] : [null, null];
  // a charger within 25 km of the driver: the map first shows both, the driver's dot and the charger; once the driver goes to
  // another place (swipe, arrows, a pin) the map flies to that place
  const near = chosen && lat !== null && s.here && c && s.km(c) <= 60 ? { lat: s.here.lat, lng: s.here.lng } : undefined;
  const nearKey = near ? `${near.lat.toFixed(3)},${near.lng.toFixed(3)}` : "";
  const focus = React.useMemo(
    () => (privStep && priv && priv.lat !== null && priv.lng !== null ? { lat: priv.lat, lng: priv.lng, zoom: CLOSE_ZOOM, key } : widening ? { lat: widening.lat, lng: widening.lng, zoom: zoomForKm(widening.km, widening.lat, width), key: reach } : onMe ? { lat: onMe.lat, lng: onMe.lng, zoom: zoomFor(onMe), key } : chosen && lat !== null ? { lat, lng, zoom: CLOSE_ZOOM, key, both: byHand.current ? undefined : near } : look || chosen ? all : null),
    // near changes with every step of the driver: only a move of about 100 m counts
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [widening?.km, onMe, chosen, look, lat, lng, all, key, nearKey, privStep, priv?.id],
  );
  const onPin = React.useCallback(
    async (id: string) => {
      // none was near: a charger pressed on the map comes on the card, however far
      if (step === "empty") {
        picked.current = true;
        setKept(id);
        setSel(id);
        setStep("chargers");
        return setKey((k) => k + 1);
      }
      if (!browsing) return;
      setAim(null);
      picked.current = true;
      byHand.current = true;
      setSel(id);
      setKey((k) => k + 1);
    },
    [browsing, step],
  );
  // which way the phone faces: a white point on the blue dot, next to the beam that shows the way to the charger
  // compass mode (a second press of the location button): the map turns with the phone, like Google Maps
  const [compass, setCompass] = React.useState(false);
  // how far the map is turned, and a number that turns it back to north up (the compass button)
  const [turn, setTurn] = React.useState(0);
  const [north, setNorth] = React.useState(0);
  // the road from the driver to the charger on the card, from Ola Maps (like Google Maps): asked a moment after the card stops,
  // kept per site and per spot of about 100 m, so swiping back and forth asks nothing again
  type Road = { line: [number, number][]; km: number; m: number | null; min: number | null };
  const roadsKept = React.useRef(new Map<string, Road | null>());
  const [road, setRoad] = React.useState<{ key: string; r: Road | null } | null>(null);
  // per site, not per charger: sliding the chargers of one site keeps the same road
  // shown only after the direction button of that place was pressed; the button then reads Start (Google Maps)
  const [routeSite, setRouteSite] = React.useState<string | null>(null);
  const siteOf = (x: Charger) => x.siteId ?? x.site;
  // like Google Maps: the route belongs to the place it was asked for; going to another place clears it, so coming back
  // shows the plain direction button again
  const cSite = c ? siteOf(c) : null;
  React.useEffect(() => {
    setRouteSite((r) => (r && r !== cSite ? null : r));
  }, [cSite]);
  const routeKey = step === "chargers" && !open && s.here && c && onMap(c) && routeSite === siteOf(c) ? `${siteOf(c)}@${s.here.lat.toFixed(3)},${s.here.lng.toFixed(3)}` : null;
  React.useEffect(() => {
    if (!routeKey || !s.here || !c || !LIVE) return;
    if (roadsKept.current.has(routeKey)) return void setRoad({ key: routeKey, r: roadsKept.current.get(routeKey) ?? null });
    const from = { lat: s.here.lat, lng: s.here.lng };
    const to = { lat: c.lat as number, lng: c.lng as number };
    let gone = false;
    const t = setTimeout(() => {
      void call<{ line: [number, number][]; km?: number; m?: number; min?: number | null }>("route", { from, to }).then((r) => {
        const got = r.ok && r.data.line?.length > 1 ? { line: r.data.line, km: r.data.km ?? 0, m: r.data.m ?? null, min: r.data.min ?? null } : null;
        roadsKept.current.set(routeKey, got);
        if (!gone) setRoad({ key: routeKey, r: got });
      });
    }, 350);
    return () => {
      gone = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);
  const roadNow = road && road.key === routeKey ? road.r : null;
  // the booked place's card: how far it is by road and how long the drive takes (straight-line distance until the road is known)
  const bookKey = step === "booking" && booking?.state === "booked" && s.here && onMap(booking.c) ? `${siteOf(booking.c)}@${s.here.lat.toFixed(3)},${s.here.lng.toFixed(3)}` : null;
  const [bookRoad, setBookRoad] = React.useState<{ key: string; r: Road | null } | null>(null);
  React.useEffect(() => {
    if (!bookKey || !s.here || !booking || !LIVE) return;
    if (roadsKept.current.has(bookKey)) return void setBookRoad({ key: bookKey, r: roadsKept.current.get(bookKey) ?? null });
    let gone = false;
    void call<{ line: [number, number][]; km?: number; m?: number; min?: number | null }>("route", { from: { lat: s.here.lat, lng: s.here.lng }, to: { lat: booking.c.lat as number, lng: booking.c.lng as number } }).then((r) => {
      const got = r.ok && r.data.line?.length > 1 ? { line: r.data.line, km: r.data.km ?? 0, m: r.data.m ?? null, min: r.data.min ?? null } : null;
      roadsKept.current.set(bookKey, got);
      if (!gone) setBookRoad({ key: bookKey, r: got });
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookKey]);
  const bookRoadNow = bookRoad && bookRoad.key === bookKey ? bookRoad.r : null;
  const trip = !booking || !s.here || !onMap(booking.c) ? null : bookRoadNow ? { far: roadFar(bookRoadNow), min: bookRoadNow.min } : { far: kmText(kmBetween(s.here, booking.c)), min: null };
  // the drive time and length of that road, shown in turn with Start on the card's button; under 1 km in metres (rounded to 10 m), like Google Maps
  const roadTime = roadNow && roadNow.line.length > 1 ? { min: roadNow.min, far: roadFar(roadNow) } : null;
  // the my-location button, like Google Maps: only once the driver has moved the map away from the blue dot (or to turn the map with the phone when on it)
  const [meSeen, setMeSeen] = React.useState(false);

  // the way the phone faces: the beam on the blue dot, and the map in compass mode
  const facing = useHeading(step === "chargers" && !open);
  React.useEffect(() => setCompass(false), [at, open]);
  const mapNeedsMe = chosen || privStep || step === "finding" || step === "nolocation" || step === "empty";
  useFollow(mapNeedsMe, again, s.setHere);
  const show = (here: Here) => {
    setAim({ here, at: sel, t: Date.now() });
    setKey((k) => k + 1);
  };
  /** The location button: moves the map to where the phone is, or says why that is not possible. */
  const findMe = async () => {
    if (locating) return;
    // known already: the map moves at once, and again when the phone has a better position
    if (s.here) show(s.here);
    // the live follow gave a position a moment ago: that is where you are, no need to wait for a new one
    if (s.here && Date.now() - hereAt.current < 30_000) return;
    setLocating(true);
    const r = await locate();
    setLocating(false);
    const settings = () => void Linking.openSettings();
    if ("problem" in r) {
      haptic.bad();
      if (r.problem === "refused" && Platform.OS === "web") return say("Your location is not allowed", "Allow it for this site in your browser's settings, then press the button again.");
      if (r.problem === "off" && Platform.OS === "web") return say("Location is off", "Turn it on in the settings of your phone or computer, then press the button again.");
      if (r.problem === "refused") return offer("Your location is not allowed", "Allow it for this app in Settings, then press the button again.", "Open Settings", settings);
      if (r.problem === "off") return offer("Location is off", "Turn on Location Services in Settings, then press the button again.", "Open Settings", settings);
      return say("Your location was not found", "Go outside or near a window, then press the button again.");
    }
    s.setHere(r.here);
    setAgain((n) => n + 1);
    show(r.here);
    if (r.here.acc > ROUGH && !s.explained.rough) {
      s.setExplained((x) => ({ ...x, rough: true }));
      if (Platform.OS === "web") return say("This is only a rough area", "The blue circle shows where you can be. A phone with GPS finds the exact place.");
      offer("This is only a rough area", "The blue circle shows where you can be. For the exact place, turn on Precise Location for this app in Settings.", "Open Settings", settings);
    }
  };
  // when the phone last told us where it is (the live follow updates it while the map is open)
  const hereAt = React.useRef(0);
  React.useEffect(() => {
    if (s.here) hereAt.current = Date.now();
  }, [s.here]);
  const better = React.useEffectEvent(() => {
    const h = s.here;
    if (!h) return;
    // the first position: the nearest charger is shown, unless another one was chosen
    if (LIVE && !picked.current && (step === "finding" || step === "chargers")) {
      picked.current = true;
      setSel(s.near(h) || sel);
    }
    // allowed in Settings meanwhile
    if (step === "nolocation") return setStep("finding");
    // the first seconds bring better positions: the map follows them
    if (aim && Date.now() - aim.t < 15_000 && h.acc < aim.here.acc * 0.7) setAim({ ...aim, here: h });
  });
  React.useEffect(() => better(), [s.here]);
  const toCharge = (x = c) => {
    if (!x) return;
    setPlugged(false);
    setFailed("");
    if (!x.waiting && !x.free && x.noPay) {
      setStep(home);
      return say("You cannot charge here now", x.noPay);
    }
    // every new payment starts at ₹0, never the last amount
    setAmount("");
    setStep(x.waiting || x.free ? "allowance" : "amount");
  };
  /** Held to the charger: what was chosen for it, or the first time an offer to choose. */
  const toTap = (x = c) => {
    if (!s.tap.on && s.explained.tap) return toCharge(x);
    setPlugged(false);
    setFailed("");
    setStep(s.tap.on ? "tap" : "tapnew");
  };
  /** The website asks the server first what this driver has at the charger. */
  const ready = async (what: "charge" | "tap", x: Charger) => {
    const next = what === "tap" ? toTap : toCharge;
    if (!LIVE) return next(x);
    asking.current = true;
    setStep("ready");
    const r = await s.look(x.id);
    if (typeof r !== "string") return next(r);
    setStep("chargers");
    say("You cannot charge here now", r);
  };
  const missing = (): Step | null => (!s.signedIn ? "phone" : !nameOk(s.name) || !emailOk(s.email) ? "you" : !s.car ? "vehicle" : null);
  /** Name, email and a vehicle are needed first; what was wanted is opened afterwards. */
  const go = (what: "charge" | "book" | "tap", x = c) => {
    setOpen(false);
    setMoving(false);
    if (!x) return;
    const m = missing();
    if (!m) return what === "book" ? setStep("book") : void ready(what, x);
    setWant(what);
    setStep(m);
  };
  /** Where somebody starts who has just come or signed in. */
  const first = () => {
    const m = missing();
    if (m) setStep(m);
    else if (s.live) setStep("charging");
    else enter();
  };
  const charge = () => go("charge");
  const see = (id: string) => {
    setOpen(false);
    setMoving(false);
    setShown(id);
    setStep("booking");
  };
  const startBooking = () => {
    if (!booking) return;
    s.pickCar(booking.car);
    picked.current = true;
    setKept(booking.c.id);
    setSel(booking.c.id);
    void ready("charge", booking.c);
  };
  const toCars = () => router.push("/vehicles");
  /** a charge is paid from the wallet; the family owner's wallet when only that covers it */
  const toPay = () => {
    setFailed("");
    setBy(s.spendable < paying && c?.family && c.family.can >= paying ? "family" : "wallet");
    setStep("pay");
  };
  const toProfile = () => {
    if (s.signedIn) return router.push("/profile");
    setOpen(false);
    setWant(null);
    setStep("phone");
  };
  /** Looking for chargers; the first time after saying why the phone will ask for the location. */
  const find = () => {
    if (s.explained.location) return setStep("finding");
    // allowed already (asked before, or in Settings): straight on
    void allowed().then((yes) => {
      if (yes) s.setExplained((x) => ({ ...x, location: true }));
      setStep(yes ? "finding" : "asklocation");
    });
  };
  /** signed in, with name, email and a vehicle */
  const enter = () => {
    if (!want) return find();
    setWant(null);
    if (want === "book") setStep("book");
    else if (c) void ready(want, c);
    else find();
  };
  const toVehicle = () => (s.car ? (s.live ? setStep("charging") : enter()) : setStep("vehicle"));

  // the buttons over the card ride on its top edge
  const edge = useSharedValue(0);
  React.useEffect(() => {
    edge.value = edge.value === 0 ? cardH : withSpring(cardH, spring.move);
  }, [cardH, edge]);
  const ride = useAnimatedStyle(() => ({ bottom: bottom + edge.value + space.m }));

  // "none near you" was said before the chargers came (just signed in, a slow network): look again with them
  const arrived = React.useEffectEvent(() => {
    if (step !== "empty" || !s.chargers.length || kept) return;
    setReach(0);
    setStep("finding");
  });
  React.useEffect(() => arrived(), [s.chargers.length]);
  const lookAgain = () => {
    setReach(0);
    void s.reload();
    setStep("finding");
  };
  /** The card is as wide as the phone; on a computer it stays in the middle, and the buttons with it. */
  const cardW = Math.min(width - cardEdge * 2, widest.card);
  const side = Math.round((width - cardW) / 2);

  const body = () => {
    // a charger opened: its card grows out of the small one, over whatever step is under it
    if (open && list.length)
      return (
        <DetailCard
          bare={tall ? inset.bottom : undefined}
          head={tall ? top + 48 + space.s : undefined}
          // page top, the gap, the price, the connectors heading and their first row, then the buttons at the bottom
          photos={tall ? Math.round(0.86 * Math.min(440, Math.max(176, height - (top + 56) - 12 - 16 - 76 - 16 - 136 - 20 - (52 + 12 + inset.bottom)))) : undefined}
          mins={s.drive(list[at])}
          onScrolled={(away) => (fade.value = withTiming(away ? 1 : 0, { duration: 180 }))}
          c={list[at]}
          place={list.filter((x) => (x.siteId ?? x.site) === (list[at].siteId ?? list[at].site)).sort(byUse)}
          onPick={(x) => setAt(Math.max(0, list.findIndex((y) => y.id === x.id)))}
          km={s.km(list[at])}
          fav={s.favs.includes(list[at].id)}
          onFav={() => s.fav(list[at].id)}
          onClose={() => setOpen(false)}
          onCharge={charge}
          onBook={() => go("book")}
          told={s.tell.includes(list[at].id)}
          onTell={() => s.tellMe(list[at].id)}
          charging={!!s.live}
          onDirections={() => directions(list[at])}
          charges={s.charges}
          onRate={(id, n, text) => s.rate(id, n, text)}
          onReview={(id, n, text) => s.review(id, n, text)}
          tall={tall}
          onTall={setTall}
        />
      );
    switch (step) {
      case "phone":
        return (
          <PhoneStep
            phone={s.phone}
            setPhone={s.setPhone}
            onNext={async () => {
              const wrong = await s.sendCode();
              if (wrong === null) setStep("code");
              return wrong;
            }}
            onDoc={(doc) => router.push(`/terms?doc=${doc}`)}
          />
        );
      case "code":
        return (
          <CodeStep
            phone={s.phone}
            check={s.checkCode}
            again={s.sendCode}
            onBack={() => setStep("phone")}
            onDone={() => setEntered(true)}
          />
        );
      case "you":
        return (
          <YouStep was={s} busy={saving} onNext={(name, email) => void save(() => s.saveYou(name, email), toVehicle)} />
        );
      case "vehicle":
        return (
          <VehicleStep
            onNext={(v) => void save(() => s.addCar(v), enter)}
          />
        );
      case "asklocation":
        return (
          <AskLocation
            onNext={() => {
              s.setExplained((x) => ({ ...x, location: true }));
              // the phone asks now; the nearest charger is shown first. Refused: the chargers are shown all the same
              void locate().then((r) => {
                if ("here" in r) {
                  s.setHere(r.here);
                  setSel(s.near(r.here) || null);
                }
                setStep("finding");
              });
            }}
          />
        );
      case "asknotify":
        return (
          <AskNotify
            charging={askFor === "charge"}
            onNext={() => {
              s.setExplained((x) => ({ ...x, notify: true }));
              void s.allowNotices();
              setStep(home);
            }}
          />
        );
      case "private":
        return priv ? <PrivateStep p={priv} onNearest={nearest} onAsk={() => { setAmount(""); setAskErr(null); setStep("askamount"); }} onClose={leavePrivate} /> : null;
      case "askamount":
        return priv ? <AmountStep c={asCharger(priv)} car={s.car} cap={null} onCar={toCars} text={amount} setText={setAmount} plugged onClose={() => setStep("private")} onNext={() => void sendAsk()} ask={{ busy: askBusy, error: askErr }} /> : null;
      case "askwait":
        return priv ? <AskWaitStep p={priv} now={askNow} onCancel={() => void cancelAsk()} onNearest={nearest} onClose={leavePrivate} /> : null;
      case "finding":
        return null;
      case "ready":
        return asking.current ? <WaitStep text="Asking the charger" /> : null;
      case "nolocation":
        return <NoLocation onSettings={() => (Platform.OS === "web" ? setStep("finding") : void Linking.openSettings())} onSearch={() => router.push("/search")} />;
      case "nointernet":
        return <NoInternet onAgain={lookAgain} />;
      case "empty":
        return <NoChargers onSearch={() => router.push("/search")} onAgain={lookAgain} />;
    }
    if (none) return <Widening km={reachKm} before={reach ? REACH[reach - 1] : null} onSearch={() => router.push("/search")} />;
    if (!c) return null;
    switch (step) {
      case "chargers":
        return (
          <ChargersStep
            list={list}
            at={at}
            onAt={setAt}
            km={s.km}
            drive={s.drive}
            width={cardW}
            onOpen={() => setOpen(true)}
            onCharge={(i) => {
              setAt(i);
              go("charge", list[i]);
            }}
            told={s.tell}
            onTell={s.tellMe}
            routed={(x) => (routeSite === siteOf(x) ? (roadNow && roadNow.line.length > 1 ? "ready" : "loading") : null)}
            roadText={roadTime ? [roadTime.min ? `${roadTime.min} min` : null, roadTime.far].filter((t): t is string => !!t) : []}
            onDirections={(x) => {
              // first press: the road, time and km on the map; second (Start): Google Maps drives there
              if (routeSite === siteOf(x) || !s.here || !onMap(x)) directions(x);
              else setRouteSite(siteOf(x));
            }}
          />
        );
      case "tap": {
        const job = tapJob(s.tap, c, s.spendable);
        return (
          <TapStep
            key={c.id}
            c={c}
            car={s.car}
            set={s.tap}
            job={job}
            can={s.spendable}
            cap={s.capOf(c, job.by === "free")}
            plugged={plugged}
            onCar={toCars}
            onClose={() => setStep("chargers")}
            onStart={() => begin(job)}
            onOther={() => {
              setAmount(String(taxOf(job.paid, gstPct(c.gst)).base));
              setStep("amount");
            }}
            onPay={() => {
              setAmount(String(taxOf(job.paid, gstPct(c.gst)).base));
              setBy("wallet");
              setStep("pay");
            }}
          />
        );
      }
      case "tapnew":
        return (
          <TapNewStep
            c={c}
            onSet={() => router.push("/tap")}
            onNot={() => {
              s.setExplained((x) => ({ ...x, tap: true }));
              toCharge();
            }}
          />
        );
      case "amount":
        return <AmountStep c={c} car={s.car} cap={s.capOf(c, false)} onCar={toCars} text={amount} setText={setAmount} plugged={plugged} onClose={() => setStep("chargers")} onNext={toPay} />;
      case "allowance":
        if (c.waiting) return <PaidStep c={c} plugged={plugged} onClose={() => setStep("chargers")} onStart={() => c.waiting && begin({ by: FIRST, ...c.waiting })} />;
        if (!c.free) return <WaitStep text="One moment" />;
        return (
          <AllowanceStep
            c={c}
            car={s.car}
            cap={s.capOf(c, true)}
            onCar={toCars}
            plugged={plugged}
            onClose={() => setStep("chargers")}
            onStart={(kwh) => {
              haptic.good();
              begin({ by: c.free?.bill === undefined ? "free" : "bill", paid: 0, kwh });
            }}
            onPay={LIVE && c.free.more ? () => (setAmount(""), setStep("amount")) : undefined}
          />
        );
      case "pay":
        // Add money opens here in the card, like the amount step; done, it is back to paying with the new balance
        if (topUp)
          return (
            <TopUpStep
              need={Math.max(0, paying - s.spendable)}
              onClose={() => setTopUp(false)}
              onDone={() => {
                setTopUp(false);
                setBy("wallet");
              }}
            />
          );
        return (
          <PayStep
            amount={paying}
            bill={{ c, kwh: paying / payPrice(c) }}
            onAdd={() => setTopUp(true)}
            balance={s.balance}
            can={s.spendable}
            family={c.family}
            test={c.test}
            by={by === "family" ? "family" : "wallet"}
            setBy={setBy}
            failed={failed}
            note="What you do not use stays in your wallet."
            onBack={() => setStep("amount")}
            onPay={() => {
              setFailed("");
              begin({ by: by === "family" ? "family" : "wallet", paid: paying, kwh: paying / payPrice(c) });
            }}
          />
        );
      case "paying":
        return order ? <PayingStep title="Checking your payment" text="Your bank tells us in a moment if it worked." onCancel={() => setStep(home)} /> : <PayingStep text={payingText(paying, by)} view={s.payView} onCancel={() => setStep("pay")} />;
      case "starting":
        return <StartingStep c={c} />;
      case "nostart":
        return job ? <NoStartStep c={c} job={job} why={failed} onAgain={() => setStep("starting")} onBack={() => s.notStarted(c, job.by, job.paid)} onDone={() => setStep("chargers")} onHelp={() => router.push("/help")} /> : null;
      case "charging":
        return s.live ? <ChargingStep live={s.live} onStop={s.stop} /> : null;
      case "done":
        return s.last ? <DoneStep x={s.last} onRate={(n, text) => s.rate(s.last!.id, n, text)} onReceipt={() => router.push(`/receipt/${s.last!.id}`)} onReport={() => router.push(`/report?charge=${s.last!.id}`)} onDone={() => setStep("chargers")} /> : null;
      case "book":
        return (
          <BookStep
            key={c.id}
            c={c}
            car={moving && booking ? booking.car : s.car}
            move={moving ? booking : undefined}
            taken={s.takenAt(c)}
            own={s.ownAt(c, moving && booking ? booking.car : s.car, moving ? booking?.id : undefined)}
            busy={saving}
            full={upcoming(s.bookings).filter((b) => s.car && carName(b.car) === carName(s.car)).length >= BOOKINGS_MAX}
            onCar={toCars}
            onClose={() => setStep(moving ? "booking" : home)}
            onSee={see}
            onBook={(span) => {
              const { car } = s;
              if (!car) return;
              void save(
                async () => {
                  const r = await (moving && booking ? s.moveBooking(booking.id, span) : s.book(c, car, span));
                  if ("error" in r) return r.error;
                  setShown(r.id);
                  return null;
                },
                () => {
                  haptic.good();
                  setStep("booked");
                },
                "Not booked",
              );
            }}
          />
        );
      case "booked":
        return booking ? (
          <BookedStep
            b={booking}
            moved={moving}
            onDirections={() => directions(booking.c)}
            onDone={() => {
              setMoving(false);
              if (s.explained.notify) return setStep(home);
              setAskFor("booking");
              setStep("asknotify");
            }}
          />
        ) : null;
      case "booking":
        return booking?.state === "booked" ? (
          <BookingStep
            b={booking}
            trip={trip}
            onClose={() => setStep(home)}
            onStart={startBooking}
            onDirections={() => directions(booking.c)}
            onMove={() => {
              setMoving(true);
              setStep("book");
            }}
            onCancel={() =>
              void save(
                () => s.cancelBooking(booking.id),
                () => setStep(home),
              )
            }
          />
        ) : null;
      case "missed":
        return booking ? (
          <MissedStep
            b={booking}
            onDone={() => setStep(home)}
            onAgain={() => {
              picked.current = true;
              setKept(booking.c.id);
              setSel(booking.c.id);
              setMoving(false);
              setStep("book");
            }}
          />
        ) : null;
    }
    return null;
  };

  const map = <ChargeMap dom={{ scrollEnabled: false, style: StyleSheet.absoluteFill }} scheme={theme.scheme} accent={theme.accent} pins={pins} quiet={look} selected={privStep ? (priv?.id ?? null) : chosen ? (c?.id ?? null) : null} me={mapNeedsMe ? s.here : null} toward={step === "chargers" && !open && s.here ? facing : null} way={step === "chargers" && !open && s.here && c && onMap(c) ? { lat: c.lat as number, lng: c.lng as number } : null} road={roadNow} onSeen={async (v) => setMeSeen(v)} compass={compass && step === "chargers" && !open ? facing : null} onFree={async () => { setCompass(false); setAim(null); }} north={north} onTurn={async (d) => setTurn(d)} reach={widening} focus={focus} padTop={top + 60 + (s.soon && s.signedIn && REMIND.includes(step) ? size.tap + space.s : 0) + (s.asks.length && s.signedIn && !privStep && REMIND.includes(step) ? size.tap + space.s : 0)} padBottom={Math.min(cardH + 40, height * 0.6)} onPin={onPin} />;
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      {/* the map is a web view: Android must never draw it into a blur layer (Android 17's WebView crashes the app doing that), so the
          glass over it is a dark tint there, not a blur */}
      <View style={StyleSheet.absoluteFill}>{map}</View>
      <BlurTarget.Provider value={null}>
        {page ? (
          <Animated.View entering={popIn} exiting={popOut} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: color.bg }}>
            {body()}
          </Animated.View>
        ) : null}
        <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, height: top + (page ? 120 : 96) }, fadeStyle]}>
          <LinearGradient colors={[color.bg, bgAlpha(0.85), bgAlpha(0)]} locations={page ? [0, 0.55, 1] : [0, 0.45, 1]} style={{ flex: 1 }} />
        </Animated.View>
        <Header top={top} actions={step === "finding" || (step === "ready" && s.ready) || chosen || TROUBLE.includes(step)} onSearch={() => router.push("/search")} onProfile={toProfile} place={page && c ? { title: c.site, sub: placeText(c), locked: !!c.private } : null} onBack={() => setOpen(false)} />
        {step === "chargers" && !open ? (
          <Animated.View entering={FadeIn.delay(200).duration(260)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={[{ position: "absolute", right: side, alignItems: "flex-end", gap: space.m }, ride]}>
            {/* one button, like Google Maps: white when the map is free, blue when it is on you, and while it turns with the phone a compass needle (red north) that turns with the map */}
            {compass ? (
              <View style={{ transform: [{ rotate: `${-turn}deg` }] }}>
                <Circle icon={NeedleIcon} label="Stop turning the map with the phone, north up" onPress={() => { setCompass(false); setNorth((n) => n + 1); }} />
              </View>
            ) : (
              !s.here || !meSeen || onMe || locating ? (
                <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)}>
                  <Circle icon={LocateFixed} label={onMe && Platform.OS !== "web" ? "Turn the map with the phone" : "Show my location"} busy={locating} tint={onMe ? color.me : undefined} onPress={() => (onMe && s.here && Platform.OS !== "web" ? setCompass(true) : void findMe())} />
                </Animated.View>
              ) : null
            )}
            <View style={{ flexDirection: "row", gap: space.m }}>
              <Circle icon={ArrowLeft} label="Previous place" onPress={() => step1(-1)} />
              <Circle icon={ArrowRight} label="Next place" onPress={() => step1(1)} />
            </View>
          </Animated.View>
        ) : null}
        {step === "chargers" && !open ? (
          <Animated.View entering={FadeIn.delay(200).duration(260)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={[{ position: "absolute", left: side }, ride]}>
            <Press label="Scan the code on a charger" onPress={() => router.push("/scan")}>
              <Glass radius={size.circle / 2} interactive style={{ height: size.circle, flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: space.l }}>
                <View>
                  <ScanQrCode size={22} strokeWidth={1.75} color={color.text} />
                </View>
                <T s="subhead" maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold" }}>
                  Scan
                </T>
              </Glass>
            </Press>
          </Animated.View>
        ) : null}
        {s.soon && s.signedIn && !open && REMIND.includes(step) && !(step === "amount" && height < 740) ? (
          <Animated.View entering={FadeIn.duration(260)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={{ position: "absolute", top: top + 48 + space.m, left: margin + 36, right: margin, alignItems: "flex-end" }}>
            <BookingPill b={s.soon} onPress={() => s.soon && see(s.soon.id)} />
          </Animated.View>
        ) : null}
        {s.asks.length && s.signedIn && !open && !privStep && REMIND.includes(step) ? (
          <Animated.View entering={FadeIn.duration(260)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={{ position: "absolute", top: top + 48 + space.m + (s.soon ? size.tap + space.s : 0), left: margin + 36, right: margin, alignItems: "flex-end" }}>
            {/* a request for a private charger waits for its owner: like a booking, it stays on the map until it is answered */}
            <Press label={`Waiting for approval at ${s.asks[0].site}`} onPress={() => s.setAsk({ private: s.asks[0].chargerId })}>
              <Glass radius={size.tap / 2} interactive style={{ height: size.tap, flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: space.l }}>
                <View>
                  <Clock size={18} color={color.amber} />
                </View>
                <T s="footnote" numberOfLines={1} maxFontSizeMultiplier={1.2} c={color.amber} style={{ fontFamily: "Poppins_600SemiBold" }}>
                  Waiting for approval
                </T>
                <T s="footnote" c={color.text2} numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ flexShrink: 1 }}>
                  {s.asks[0].site}
                </T>
              </Glass>
            </Press>
          </Animated.View>
        ) : null}
        {page ? null : <MorphCard step={open ? "detail" : step} bottom={bottom} fill={open || step === "vehicle" || step === "book"} max={open && !tall ? Math.min(height - top - 60 - bottom, Math.round(height * 0.55)) : height - top - 60 - bottom} onHeight={setCardH}>
          {body()}
        </MorphCard>}
      </BlurTarget.Provider>
    </View>
  );
}

/** The length of a road: "850 m" under 1 km (rounded to 10 m), else "2.8 km"; measured along the line when the server sent no metres. */
function roadFar(road: { line: [number, number][]; km: number; m: number | null }) {
  const meters =
    road.m ??
    road.line.reduce((sum, p, i) => {
      if (!i) return sum;
      const q = road.line[i - 1];
      const rad = Math.PI / 180;
      const x = (p[0] - q[0]) * rad * Math.cos(((p[1] + q[1]) / 2) * rad);
      const y = (p[1] - q[1]) * rad;
      return sum + Math.hypot(x, y) * 6371000;
    }, 0);
  return meters < 1000 ? `${Math.max(10, Math.round(meters / 10) * 10)} m` : `${road.km} km`;
}
