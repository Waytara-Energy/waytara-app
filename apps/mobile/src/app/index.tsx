import * as React from "react";
import { BackHandler, Linking, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { BlurTargetView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { ArrowLeft, ArrowRight, LocateFixed } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChargeMap from "@/map/map";
import { AllowanceStep, AmountStep } from "@/screens/amount";
import { ChargersStep } from "@/screens/chargers";
import { ChargingStep, DoneStep } from "@/screens/charging";
import { Detail } from "@/screens/detail";
import { FindingStep } from "@/screens/finding";
import { PayingStep, PayStep } from "@/screens/pay";
import { CodeStep, PhoneStep, YouStep } from "@/screens/sign-in";
import { NoChargers, NoInternet, NoLocation } from "@/screens/trouble";
import { VehicleStep } from "@/screens/vehicle";
import { CHARGERS, type Charger } from "@/data/chargers";
import { STEPS, useStore, type PayKey, type Step } from "@/data/store";
import { Circle } from "@/ui/buttons";
import { BlurTarget } from "@/ui/glass";
import { haptic } from "@/ui/haptics";
import { Header } from "@/ui/header";
import { MorphCard } from "@/ui/morph-card";
import { margin, space, spring } from "@/ui/tokens";

// The whole flow over one map: sign in, code, details (first time), vehicle, finding, chargers, amount, payment, charging, finished. One glass
// card changes from step to step. A charger in full slides over it; search, profile, wallet and history are pages of their own.
// Design stage: sample data, nothing is sent anywhere.

/** Steps where a charger is chosen: the map shows it. */
const CHOSEN: Step[] = ["chargers", "amount", "allowance", "pay", "paying", "charging", "done"];
const TROUBLE: Step[] = ["nolocation", "nointernet", "empty"];
const BACK: Partial<Record<Step, Step>> = { code: "phone", amount: "chargers", allowance: "chargers", pay: "amount", paying: "pay", done: "chargers" };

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
  const [cardH, setCardH] = React.useState(0);
  const [amount, setAmount] = React.useState("500");
  const [plugged, setPlugged] = React.useState(false);
  const [by, setBy] = React.useState<PayKey>("gpay");
  const [failed, setFailed] = React.useState(false);
  /** pressed Charge before signing in: go there afterwards */
  const [want, setWant] = React.useState(false);

  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const top = Math.max(inset.top, margin);
  const bottom = margin;
  const mapView = React.useRef(null);
  const c = s.live && step === "charging" ? s.live.c : s.last && step === "done" ? s.last.c : CHARGERS[at];
  const chosen = CHOSEN.includes(step);
  const paying = Number(amount) || 0;

  const devStart = React.useEffectEvent(() => {
    if (!dev || dev === "phone" || dev === "code") return;
    s.setSignedIn(true);
    s.setPhone("9999900001");
    if (dev === "charging" || dev === "done") s.start(c, "gpay", 500, 500 / c.price);
    if (dev === "done") setStep("charging");
  });
  React.useEffect(() => devStart(), []);

  const charging = !!s.live;
  React.useEffect(() => {
    if (step !== "finding") return;
    const t = setTimeout(() => setStep(charging ? "charging" : "chargers"), 2600);
    return () => clearTimeout(t);
  }, [step, charging]);

  // for the design: the car is "plugged in" after a few seconds; the real app hears it from the charger
  const waits = (step === "amount" || step === "allowance") && !plugged;
  React.useEffect(() => {
    if (!waits) return;
    const t = setTimeout(() => {
      setPlugged(true);
      haptic.good();
    }, 5000);
    return () => clearTimeout(t);
  }, [waits]);

  // for the design: the payment comes in by itself
  const paid = React.useEffectEvent(() => {
    if (s.payFails) {
      s.setPayFails(false);
      setFailed(true);
      setStep("pay");
      return haptic.bad();
    }
    haptic.good();
    s.start(c, by, paying, paying / c.price);
    setStep("charging");
  });
  React.useEffect(() => {
    if (step !== "paying") return;
    const t = setTimeout(paid, 2500);
    return () => clearTimeout(t);
  }, [step]);

  // the charge ended by itself, or was stopped
  const over = step === "charging" && !s.live && !!s.last;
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
      setAt(CHARGERS.findIndex((x) => x.id === a.charger));
      if (s.live) setOpen(true);
      else setStep("chargers");
    } else if (a.step) setStep(a.step);
  });
  React.useEffect(() => asked(), [s.ask]);

  // Android's back button goes one step back; on the first step and while charging it leaves the app as usual
  const goBack = React.useEffectEvent(() => {
    if (open) {
      setOpen(false);
      return true;
    }
    const to = BACK[step];
    if (to) setStep(to);
    return !!to;
  });
  useFocusEffect(
    React.useCallback(() => {
      const b = BackHandler.addEventListener("hardwareBackPress", () => goBack());
      return () => b.remove();
    }, []),
  );

  const pins = React.useMemo(() => (chosen ? CHARGERS.map((x) => ({ id: x.id, lat: x.lat, lng: x.lng, state: x.state, label: `${x.site}, ${x.label}` })) : []), [chosen]);
  const focus = React.useMemo(() => (chosen ? { lat: c.lat, lng: c.lng, key } : null), [chosen, c, key]);
  const browsing = step === "chargers";
  const onPin = React.useCallback(async (id: string) => (browsing ? setAt(CHARGERS.findIndex((x) => x.id === id)) : undefined), [browsing]);
  const toCharge = () => {
    setPlugged(false);
    setFailed(false);
    setStep(CHARGERS[at].free ? "allowance" : "amount");
  };
  const charge = () => {
    setOpen(false);
    if (s.signedIn) return toCharge();
    setWant(true);
    setStep("phone");
  };
  /** the wallet first when it covers the amount */
  const toPay = () => {
    setFailed(false);
    if (s.balance >= paying) setBy("wallet");
    else if (by === "wallet") setBy("gpay");
    setStep("pay");
  };
  const toProfile = () => {
    if (s.signedIn) return router.push("/profile");
    setOpen(false);
    setWant(false);
    setStep("phone");
  };
  /** signed in, and the vehicle is known or skipped */
  const enter = () => {
    if (!want) return setStep("finding");
    setWant(false);
    toCharge();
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
        return <PhoneStep phone={s.phone} setPhone={s.setPhone} onNext={() => setStep("code")} onBrowse={() => {
              setWant(false);
              setStep("finding");
            }} />;
      case "code":
        return (
          <CodeStep
            phone={s.phone}
            onBack={() => setStep("phone")}
            onDone={() => {
              s.setSignedIn(true);
              if (s.name) toVehicle();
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
            picked={s.car}
            onPick={s.setCar}
            onNext={(v) => {
              s.setCar(v);
              enter();
            }}
          />
        );
      case "finding":
        return <FindingStep />;
      case "chargers":
        return <ChargersStep list={CHARGERS} at={at} onAt={setAt} width={width - margin * 2} favs={s.favs} onFav={s.fav} onOpen={() => setOpen(true)} onCharge={charge} told={s.tell} onTell={s.tellMe} onDirections={directions} />;
      case "amount":
        return <AmountStep c={c} text={amount} setText={setAmount} plugged={plugged} onClose={() => setStep("chargers")} onNext={toPay} onWallet={() => router.push("/wallet")} />;
      case "allowance":
        return (
          <AllowanceStep
            c={c}
            plugged={plugged}
            onClose={() => setStep("chargers")}
            onStart={(kwh) => {
              haptic.good();
              s.start(c, "free", 0, kwh);
              setStep("charging");
            }}
          />
        );
      case "pay":
        return (
          <PayStep
            amount={paying}
            balance={s.balance}
            by={by === "wallet" && s.balance < paying ? "gpay" : by}
            setBy={setBy}
            failed={failed}
            note="What you do not use goes back to where you paid from."
            onBack={() => setStep("amount")}
            onPay={() => {
              setFailed(false);
              if (by !== "wallet" || s.balance < paying) {
                if (by === "wallet") setBy("gpay");
                return setStep("paying");
              }
              s.start(c, "wallet", paying, paying / c.price);
              setStep("charging");
            }}
          />
        );
      case "paying":
        return <PayingStep amount={paying} by={by} onCancel={() => setStep("pay")} />;
      case "charging":
        return s.live ? <ChargingStep live={s.live} onStop={s.stop} /> : null;
      case "done":
        return s.last ? <DoneStep x={s.last} onRate={(n) => s.rate(s.last!.id, n)} onReceipt={() => router.push(`/receipt/${s.last!.id}`)} onDone={() => setStep("chargers")} /> : null;
      case "nolocation":
        return <NoLocation onSettings={() => (Platform.OS === "web" ? setStep("finding") : void Linking.openSettings())} onSearch={() => router.push("/search")} />;
      case "nointernet":
        return <NoInternet onAgain={() => setStep("finding")} />;
      case "empty":
        return <NoChargers onSearch={() => router.push("/search")} onAgain={() => setStep("finding")} />;
    }
  };

  const map = <ChargeMap dom={{ scrollEnabled: false, style: StyleSheet.absoluteFill }} pins={pins} selected={chosen ? c.id : null} focus={focus} padTop={top + 60} padBottom={Math.min(cardH + 40, height * 0.6)} onPin={onPin} />;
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
            <Circle icon={LocateFixed} label="Back to this charger" onPress={() => setKey((k) => k + 1)} />
            <View style={{ flexDirection: "row", gap: space.m }}>
              <Circle icon={ArrowLeft} label="Previous charger" onPress={() => setAt((i) => (i + CHARGERS.length - 1) % CHARGERS.length)} />
              <Circle icon={ArrowRight} label="Next charger" onPress={() => setAt((i) => (i + 1) % CHARGERS.length)} />
            </View>
          </Animated.View>
        ) : null}
        <MorphCard step={step} bottom={bottom} fill={step === "vehicle" ? height - top - 60 - bottom : undefined} onHeight={setCardH}>
          {body()}
        </MorphCard>
      </BlurTarget.Provider>
      {open ? (
        <Animated.View entering={SlideInDown.springify().duration(480).dampingRatio(1)} exiting={SlideOutDown.duration(260)} style={StyleSheet.absoluteFill}>
          <Detail
            c={CHARGERS[at]}
            top={top}
            bottom={Math.max(inset.bottom, margin)}
            fav={s.favs.includes(CHARGERS[at].id)}
            onFav={() => s.fav(CHARGERS[at].id)}
            onBack={() => setOpen(false)}
            onPrev={at > 0 ? () => setAt(at - 1) : undefined}
            onNext={at < CHARGERS.length - 1 ? () => setAt(at + 1) : undefined}
            onCharge={charge}
            told={s.tell.includes(CHARGERS[at].id)}
            onTell={() => s.tellMe(CHARGERS[at].id)}
            charging={!!s.live}
            onDirections={() => directions(CHARGERS[at])}
            onProfile={toProfile}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
