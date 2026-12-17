import * as React from "react";
import { BackHandler, Linking, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { BlurTargetView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { ArrowLeft, ArrowRight, LocateFixed, ScanQrCode } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChargeMap from "@/map/map";
import { AllowanceStep, AmountStep } from "@/screens/amount";
import { AskLocation, AskNotify } from "@/screens/ask";
import { BookedStep, BookingPill, BookingStep, BookStep, MissedStep } from "@/screens/book";
import { ChargersStep } from "@/screens/chargers";
import { ChargingStep, DoneStep } from "@/screens/charging";
import { Detail } from "@/screens/detail";
import { FindingStep } from "@/screens/finding";
import { PayingStep, payingText, PayStep } from "@/screens/pay";
import { CodeStep, PhoneStep, YouStep } from "@/screens/sign-in";
import { TapNewStep, TapStep } from "@/screens/tap";
import { NoStartStep, StartingStep, type Job } from "@/screens/start";
import { NoChargers, NoInternet, NoLocation } from "@/screens/trouble";
import { VehicleStep } from "@/screens/vehicle";
import { BOOKINGS_MAX, MIN, upcoming } from "@/data/booking";
import { CHARGERS, type Charger } from "@/data/chargers";
import { CLOSE_ZOOM, nearest, ROUGH, zoomFor, type Here } from "@/data/here";
import { TAP_OFF, tapJob } from "@/data/tap";
import { emailOk, nameOk } from "@/data/person";
import { carName } from "@/data/vehicles";
import { SAMPLE_CAR, STEPS, useStore, type PayKey, type Step } from "@/data/store";
import { Circle, Press } from "@/ui/buttons";
import { BlurTarget, Glass } from "@/ui/glass";
import { haptic } from "@/ui/haptics";
import { Header } from "@/ui/header";
import { locate, useFollow } from "@/ui/locate";
import { MorphCard } from "@/ui/morph-card";
import { offer, say } from "@/ui/say";
import { T } from "@/ui/text";
import { color, margin, size, space, spring } from "@/ui/tokens";

// The whole flow over one map: sign in, code, details and vehicle (first time, both required), finding, chargers, amount, payment, charging, finished. One glass
// card changes from step to step. A charger in full slides over it; search, profile, wallet and history are pages of their own.
// Design stage: sample data, nothing is sent anywhere.

/** Steps where a charger is chosen: the map shows it. */
const CHOSEN: Step[] = ["chargers", "tap", "tapnew", "amount", "allowance", "pay", "paying", "starting", "nostart", "asknotify", "charging", "done", "book", "booked", "booking", "missed"];
/** Before anything is chosen: all chargers are shown behind the card. The map can be moved and zoomed, but nothing can be pressed on it. */
const LOOK: Step[] = ["phone", "code", "you", "vehicle", "asklocation"];
/** Steps where money is on its way or has just been paid: a booking is not cancelled meanwhile. */
const IN_PAY: Step[] = ["paying", "starting", "nostart"];
/** Steps under the reminder of the next booking. */
const REMIND: Step[] = ["chargers", "amount", "allowance", "pay"];
const TROUBLE: Step[] = ["nolocation", "nointernet", "empty"];
const BACK: Partial<Record<Step, Step>> = { code: "phone", tap: "chargers", tapnew: "chargers", amount: "chargers", allowance: "chargers", pay: "amount", paying: "pay", done: "chargers", book: "chargers", booked: "chargers", booking: "chargers", missed: "chargers" };

/** The middle of the chargers, far enough away to see them all. */
const ALL = { lat: CHARGERS.reduce((a, x) => a + x.lat, 0) / CHARGERS.length, lng: CHARGERS.reduce((a, x) => a + x.lng, 0) / CHARGERS.length, zoom: 12.6, key: 0 };

const directions = (c: Charger) => void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}&travelmode=driving`);

export default function Home() {
  const router = useRouter();
  const s = useStore();
  // development only: ?step=vehicle opens a step directly
  const params = useLocalSearchParams<{ step?: string; open?: string; at?: string }>();
  const dev = __DEV__ && STEPS.includes(params.step as Step) ? (params.step as Step) : null;
  const [step, setStep] = React.useState<Step>(dev ?? "phone");
  const [at, setAt] = React.useState(Math.min(CHARGERS.length - 1, Number((__DEV__ && params.at) || 0)));
  const [open, setOpen] = React.useState(__DEV__ && params.open === "1");
  const [key, setKey] = React.useState(0);
  /** the map shows where the phone is, until another charger is chosen */
  const [aim, setAim] = React.useState<{ here: Here; at: number; t: number } | null>(null);
  const [locating, setLocating] = React.useState(false);
  const [again, setAgain] = React.useState(0);
  const [cardH, setCardH] = React.useState(0);
  const [amount, setAmount] = React.useState("500");
  const [plugged, setPlugged] = React.useState(false);
  const [by, setBy] = React.useState<PayKey>("gpay");
  const [failed, setFailed] = React.useState(false);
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
  const bottom = margin;
  const mapView = React.useRef(null);
  const booking = s.bookings.find((b) => b.id === (step === "missed" ? s.missed : shown));
  const c = s.live && step === "charging" ? s.live.c : s.last && step === "done" ? s.last.c : booking && (["booked", "booking", "missed"].includes(step) || (step === "book" && moving)) ? booking.c : CHARGERS[at];
  /** where closing something leads: to the charge while one runs */
  const home: Step = s.live ? "charging" : "chargers";
  const chosen = CHOSEN.includes(step);
  const paying = Number(amount) || 0;

  const devStart = React.useEffectEvent(() => {
    if (!dev || dev === "phone" || dev === "code") return;
    s.setSignedIn(true);
    s.setPhone("9999900001");
    if (dev !== "you" && dev !== "vehicle") {
      s.setName("Asha Rao");
      s.setEmail("asha@example.com");
      s.addCar(SAMPLE_CAR);
    }
    if (dev === "booked" || dev === "booking") setShown(s.book(c, SAMPLE_CAR, { start: Math.ceil(Date.now() / (30 * MIN)) * 30 * MIN + 60 * MIN, end: Math.ceil(Date.now() / (30 * MIN)) * 30 * MIN + 120 * MIN }));
    if (dev === "tap") s.setTap({ ...TAP_OFF, on: true });
    if (dev === "missed") s.tryBooking(0);
    if (dev === "charging" || dev === "done") s.start(c, "gpay", 500, 500 / c.price);
    if (dev === "done") setStep("charging");
    if (dev === "starting" || dev === "nostart") setJob({ by: "gpay", paid: 500, kwh: 500 / c.price });
  });
  React.useEffect(() => devStart(), []);

  const charging = !!s.live;
  React.useEffect(() => {
    if (step !== "finding") return;
    const t = setTimeout(() => setStep(charging ? "charging" : "chargers"), 2600);
    return () => clearTimeout(t);
  }, [step, charging]);

  // for the design: the car is "plugged in" after a few seconds; the real app hears it from the charger
  const waits = (step === "tap" || step === "amount" || step === "allowance") && !plugged;
  React.useEffect(() => {
    if (!waits) return;
    const t = setTimeout(() => {
      setPlugged(true);
      haptic.good();
    }, 5000);
    return () => clearTimeout(t);
  }, [waits]);

  /** Paid, or free: the charger is told to start. */
  const begin = (j: Job) => {
    setJob(j);
    setStep("starting");
  };
  // for the design: the charger answers after some seconds, or it does not
  const answer = React.useEffectEvent(() => {
    if (!job) return;
    if (s.startFails) {
      s.setStartFails(false);
      haptic.bad();
      return setStep("nostart");
    }
    haptic.good();
    s.start(c, job.by, job.paid, job.kwh);
    setAskFor("charge");
    setStep(s.explained.notify ? "charging" : "asknotify");
  });
  React.useEffect(() => {
    if (step !== "starting") return;
    const t = setTimeout(answer, 3000);
    return () => clearTimeout(t);
  }, [step]);

  // for the design: the payment comes in by itself
  const paid = React.useEffectEvent(() => {
    if (s.payFails) {
      s.setPayFails(false);
      setFailed(true);
      setStep("pay");
      return haptic.bad();
    }
    haptic.good();
    begin({ by, paid: paying, kwh: paying / c.price });
  });
  React.useEffect(() => {
    if (step !== "paying") return;
    const t = setTimeout(paid, 2500);
    return () => clearTimeout(t);
  }, [step]);

  const setInPay = s.setInPay;
  React.useEffect(() => setInPay(IN_PAY.includes(step)), [step, setInPay]);

  // the 5 minutes went by: say so, unless the driver is busy with another charger
  const late = React.useEffectEvent(() => {
    const b = s.bookings.find((x) => x.id === s.missed);
    if (!b || !s.signedIn || s.live || (["tap", "amount", "allowance", "pay", "paying", "starting", "nostart", "book"].includes(step) && b.c.id !== c.id)) return;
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
  }, [over]);

  // another page asked for a charger or a step
  const asked = React.useEffectEvent(() => {
    const a = s.ask;
    if (!a) return;
    s.setAsk(null);
    setOpen(false);
    if (a.charger) {
      const i = CHARGERS.findIndex((x) => x.id === a.charger);
      setAt(i);
      // held to the charger while charging: show the charge
      if (s.live && a.tap) return setStep("charging");
      if (s.live) return setOpen(true);
      setStep("chargers");
      // scanned: whoever stands there wants to charge; one that cannot be used now is opened to see why
      if (a.charge && CHARGERS[i].state === "free") go(a.tap ? "tap" : "charge", i);
      else if (a.charge) setOpen(true);
    } else if (a.booking) {
      setShown(a.booking);
      setMoving(false);
      setStep("booking");
    } else if (a.step) setStep(a.step);
  });
  React.useEffect(() => asked(), [s.ask]);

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
  const pins = React.useMemo(() => (chosen || look ? CHARGERS.map((x) => ({ id: x.id, lat: x.lat, lng: x.lng, state: x.state, label: `${x.site}, ${x.label}` })) : []), [chosen, look]);
  const browsing = step === "chargers";
  const onMe = browsing && aim?.at === at ? aim.here : null;
  const focus = React.useMemo(() => (onMe ? { lat: onMe.lat, lng: onMe.lng, zoom: zoomFor(onMe), key } : chosen ? { lat: c.lat, lng: c.lng, zoom: CLOSE_ZOOM, key } : look ? ALL : null), [onMe, chosen, look, c, key]);
  const onPin = React.useCallback(
    async (id: string) => {
      if (!browsing) return;
      setAim(null);
      setAt(CHARGERS.findIndex((x) => x.id === id));
      setKey((k) => k + 1);
    },
    [browsing],
  );
  const mapNeedsMe = chosen || step === "finding" || step === "nolocation";
  useFollow(mapNeedsMe, again, s.setHere);
  const show = (here: Here) => {
    setAim({ here, at, t: Date.now() });
    setKey((k) => k + 1);
  };
  /** The location button: moves the map to where the phone is, or says why that is not possible. */
  const findMe = async () => {
    if (locating) return;
    // known already: the map moves at once, and again when the phone has a better position
    if (s.here) show(s.here);
    setLocating(true);
    const r = await locate();
    setLocating(false);
    const settings = () => void Linking.openSettings();
    if ("problem" in r) {
      haptic.bad();
      if (r.problem === "refused") return offer("Your location is not allowed", "Allow it for this app in Settings, then press the button again.", "Open Settings", settings);
      if (r.problem === "off") return offer("Location is off", "Turn on Location Services in Settings, then press the button again.", "Open Settings", settings);
      return say("Your location was not found", "Go outside or near a window, then press the button again.");
    }
    s.setHere(r.here);
    setAgain((n) => n + 1);
    show(r.here);
    if (r.here.acc > ROUGH && !s.explained.rough) {
      s.setExplained((x) => ({ ...x, rough: true }));
      offer("This is only a rough area", "The blue circle shows where you can be. For the exact place, turn on Precise Location for this app in Settings.", "Open Settings", settings);
    }
  };
  const better = React.useEffectEvent(() => {
    const h = s.here;
    if (!h) return;
    // allowed in Settings meanwhile
    if (step === "nolocation") return setStep("finding");
    // the first seconds bring better positions: the map follows them
    if (aim && Date.now() - aim.t < 15_000 && h.acc < aim.here.acc * 0.7) setAim({ ...aim, here: h });
  });
  React.useEffect(() => better(), [s.here]);
  const toCharge = (i = at) => {
    setPlugged(false);
    setFailed(false);
    setStep(CHARGERS[i].free ? "allowance" : "amount");
  };
  /** Held to the charger: what was chosen for it, or the first time an offer to choose. */
  const toTap = (i = at) => {
    if (!s.tap.on && s.explained.tap) return toCharge(i);
    setPlugged(false);
    setFailed(false);
    setStep(s.tap.on ? "tap" : "tapnew");
  };
  /** Name, email and a vehicle are needed first; what was wanted is opened afterwards. */
  const go = (what: "charge" | "book" | "tap", i = at) => {
    setOpen(false);
    setMoving(false);
    const missing: Step | null = !s.signedIn ? "phone" : !nameOk(s.name) || !emailOk(s.email) ? "you" : !s.car ? "vehicle" : null;
    if (!missing) return what === "book" ? setStep("book") : what === "tap" ? toTap(i) : toCharge(i);
    setWant(what);
    setStep(missing);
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
    setAt(CHARGERS.indexOf(booking.c));
    setPlugged(false);
    setFailed(false);
    setStep(booking.c.free ? "allowance" : "amount");
  };
  const toCars = () => router.push("/vehicles");
  /** the wallet first when it covers the amount, with AutoPay if that is on */
  const toPay = () => {
    setFailed(false);
    if (s.spendable >= paying) setBy("wallet");
    else if (by === "wallet") setBy("gpay");
    setStep("pay");
  };
  const toProfile = () => {
    if (s.signedIn) return router.push("/profile");
    setOpen(false);
    setWant(null);
    setStep("phone");
  };
  /** Looking for chargers; the first time after saying why the phone will ask for the location. */
  const find = () => setStep(s.explained.location ? "finding" : "asklocation");
  /** signed in, with name, email and a vehicle */
  const enter = () => {
    if (!want) return find();
    setWant(null);
    if (want === "book") setStep("book");
    else if (want === "tap") toTap();
    else toCharge();
  };
  const toVehicle = () => (s.car ? enter() : setStep("vehicle"));

  // the buttons over the card ride on its top edge
  const edge = useSharedValue(0);
  React.useEffect(() => {
    edge.value = edge.value === 0 ? cardH : withSpring(cardH, spring.move);
  }, [cardH, edge]);
  const ride = useAnimatedStyle(() => ({ bottom: bottom + edge.value + space.m }));

  const body = () => {
    switch (step) {
      case "phone":
        return (
          <PhoneStep
            phone={s.phone}
            setPhone={s.setPhone}
            onNext={() => setStep("code")}
            onDoc={(doc) => router.push(`/terms?doc=${doc}`)}
          />
        );
      case "code":
        return (
          <CodeStep
            phone={s.phone}
            onBack={() => setStep("phone")}
            onDone={() => {
              s.setSignedIn(true);
              if (nameOk(s.name) && emailOk(s.email)) toVehicle();
              else setStep("you");
            }}
          />
        );
      case "you":
        return (
          <YouStep
            onNext={(name, email) => {
              s.setName(name);
              s.setEmail(email);
              toVehicle();
            }}
          />
        );
      case "vehicle":
        return (
          <VehicleStep
            onNext={(v) => {
              s.addCar(v);
              enter();
            }}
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
                  setAt(nearest(r.here, CHARGERS));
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
              setStep(home);
            }}
          />
        );
      case "finding":
        return <FindingStep />;
      case "chargers":
        return <ChargersStep list={CHARGERS} at={at} onAt={setAt} km={s.km} width={width - margin * 2} favs={s.favs} onFav={s.fav} onOpen={() => setOpen(true)} onCharge={charge} onBook={() => go("book")} told={s.tell} onTell={s.tellMe} onDirections={directions} />;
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
              setAmount(String(job.paid));
              setStep("amount");
            }}
            onPay={() => {
              setAmount(String(job.paid));
              setBy("gpay");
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
        return <AmountStep c={c} car={s.car} cap={s.capOf(c, false)} onCar={toCars} text={amount} setText={setAmount} plugged={plugged} onClose={() => setStep("chargers")} onNext={toPay} onWallet={() => router.push("/wallet")} />;
      case "allowance":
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
              begin({ by: "free", paid: 0, kwh });
            }}
          />
        );
      case "pay":
        return (
          <PayStep
            amount={paying}
            bill={{ c, kwh: paying / c.price }}
            onAdd={() => {
              // whoever adds money wants to pay with it: it is used as soon as it is enough
              setBy("wallet");
              router.push("/money?way=add");
            }}
            balance={s.balance}
            can={s.spendable}
            by={by === "wallet" && s.spendable < paying ? "gpay" : by}
            setBy={setBy}
            failed={failed}
            note="What you do not use goes back to where you paid from."
            onBack={() => setStep("amount")}
            onPay={() => {
              setFailed(false);
              if (by !== "wallet" || s.spendable < paying) {
                if (by === "wallet") setBy("gpay");
                return setStep("paying");
              }
              begin({ by: "wallet", paid: paying, kwh: paying / c.price });
            }}
          />
        );
      case "paying":
        return <PayingStep text={payingText(paying, by)} onCancel={() => setStep("pay")} />;
      case "starting":
        return <StartingStep c={c} />;
      case "nostart":
        return job ? <NoStartStep c={c} job={job} onAgain={() => setStep("starting")} onBack={() => s.notStarted(c, job.by, job.paid)} onDone={() => setStep("chargers")} onHelp={() => router.push("/help")} /> : null;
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
            full={upcoming(s.bookings).filter((b) => s.car && carName(b.car) === carName(s.car)).length >= BOOKINGS_MAX}
            onCar={toCars}
            onClose={() => setStep(moving ? "booking" : home)}
            onSee={see}
            onBook={(span) => {
              if (moving && booking) s.moveBooking(booking.id, span);
              else if (s.car) setShown(s.book(c, s.car, span));
              else return;
              haptic.good();
              setStep("booked");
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
            onClose={() => setStep(home)}
            onStart={startBooking}
            onDirections={() => directions(booking.c)}
            onMove={() => {
              setMoving(true);
              setStep("book");
            }}
            onCancel={() => {
              s.cancelBooking(booking.id);
              setStep(home);
            }}
          />
        ) : null;
      case "missed":
        return booking ? (
          <MissedStep
            b={booking}
            onDone={() => setStep(home)}
            onAgain={() => {
              setAt(CHARGERS.indexOf(booking.c));
              setMoving(false);
              setStep("book");
            }}
          />
        ) : null;
      case "nolocation":
        return <NoLocation onSettings={() => (Platform.OS === "web" ? setStep("finding") : void Linking.openSettings())} onSearch={() => router.push("/search")} />;
      case "nointernet":
        return <NoInternet onAgain={() => setStep("finding")} />;
      case "empty":
        return <NoChargers onSearch={() => router.push("/search")} onAgain={() => setStep("finding")} />;
    }
  };

  const map = <ChargeMap dom={{ scrollEnabled: false, style: StyleSheet.absoluteFill }} pins={pins} quiet={look} selected={chosen ? c.id : null} me={mapNeedsMe ? s.here : null} focus={focus} padTop={top + 60} padBottom={Math.min(cardH + 40, height * 0.6)} onPin={onPin} />;
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      {Platform.OS === "android" ? (
        <BlurTargetView ref={mapView} style={StyleSheet.absoluteFill}>
          {map}
        </BlurTargetView>
      ) : (
        <View style={StyleSheet.absoluteFill}>{map}</View>
      )}
      <BlurTarget.Provider value={Platform.OS === "android" ? mapView : null}>
        <LinearGradient pointerEvents="none" colors={["#000000", "rgba(0,0,0,0.85)", "rgba(0,0,0,0)"]} locations={[0, 0.45, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: top + 96 }} />
        <Header top={top} actions={step === "finding" || chosen || TROUBLE.includes(step)} onSearch={() => router.push("/search")} onProfile={toProfile} />
        {step === "chargers" ? (
          <Animated.View entering={FadeIn.delay(200).duration(260)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={[{ position: "absolute", right: margin, alignItems: "flex-end", gap: space.m }, ride]}>
            <Circle icon={LocateFixed} label="Show my location" busy={locating} tint={onMe ? color.me : undefined} onPress={() => void findMe()} />
            <View style={{ flexDirection: "row", gap: space.m }}>
              <Circle icon={ArrowLeft} label="Previous charger" onPress={() => setAt((i) => (i + CHARGERS.length - 1) % CHARGERS.length)} />
              <Circle icon={ArrowRight} label="Next charger" onPress={() => setAt((i) => (i + 1) % CHARGERS.length)} />
            </View>
          </Animated.View>
        ) : null}
        {step === "chargers" ? (
          <Animated.View entering={FadeIn.delay(200).duration(260)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={[{ position: "absolute", left: margin }, ride]}>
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
        {s.soon && s.signedIn && REMIND.includes(step) && !(step === "amount" && height < 740) ? (
          <Animated.View entering={FadeIn.duration(260)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={{ position: "absolute", top: top + 48 + space.m, left: margin + 36, right: margin, alignItems: "flex-end" }}>
            <BookingPill b={s.soon} onPress={() => s.soon && see(s.soon.id)} />
          </Animated.View>
        ) : null}
        <MorphCard step={step} bottom={bottom} fill={step === "vehicle" || step === "book"} max={height - top - 60 - bottom} onHeight={setCardH}>
          {body()}
        </MorphCard>
      </BlurTarget.Provider>
      {open ? (
        <Animated.View entering={SlideInDown.springify().duration(480).dampingRatio(1)} exiting={SlideOutDown.duration(260)} style={StyleSheet.absoluteFill}>
          <Detail
            list={CHARGERS}
            at={at}
            onAt={setAt}
            km={s.km}
            top={top}
            bottom={Math.max(inset.bottom, margin)}
            fav={s.favs.includes(CHARGERS[at].id)}
            onFav={() => s.fav(CHARGERS[at].id)}
            onBack={() => setOpen(false)}
            onCharge={charge}
            onBook={() => go("book")}
            told={s.tell.includes(CHARGERS[at].id)}
            onTell={() => s.tellMe(CHARGERS[at].id)}
            charging={!!s.live}
            onDirections={() => directions(CHARGERS[at])}
            onProfile={toProfile}
            charges={s.charges}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
