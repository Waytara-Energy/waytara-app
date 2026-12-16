import * as React from "react";
import { Alert, Linking, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { BlurTargetView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { ArrowLeft, ArrowRight, LocateFixed } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChargeMap from "@/map/map";
import { AmountStep } from "@/screens/amount";
import { ChargersStep } from "@/screens/chargers";
import { Detail } from "@/screens/detail";
import { FindingStep } from "@/screens/finding";
import { CodeStep, PhoneStep, YouStep } from "@/screens/sign-in";
import { VehicleStep } from "@/screens/vehicle";
import { CHARGERS, type Charger } from "@/data/chargers";
import type { Vehicle } from "@/data/vehicles";
import { Circle } from "@/ui/buttons";
import { BlurTarget } from "@/ui/glass";
import { Header } from "@/ui/header";
import { MorphCard } from "@/ui/morph-card";
import { margin, space, spring } from "@/ui/tokens";

// The whole flow over one map: sign in, code, details (first time), vehicle, finding, chargers, amount. One glass card changes from step to
// step. A charger in full slides over it. Design stage: sample data, nothing is sent anywhere.

const STEPS = ["phone", "code", "you", "vehicle", "finding", "chargers", "amount"] as const;
type Step = (typeof STEPS)[number];

const later = (what: string) => {
  const text = `${what} is not designed yet.`;
  if (Platform.OS === "web") window.alert(text);
  else Alert.alert("Next to design", text);
};

const directions = (c: Charger) => void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}&travelmode=driving`);

export default function Home() {
  // development only: ?step=vehicle opens a step directly
  const params = useLocalSearchParams<{ step?: string; open?: string }>();
  const first = __DEV__ && STEPS.includes(params.step as Step) ? (params.step as Step) : "phone";
  const [step, setStep] = React.useState<Step>(first);
  const [phone, setPhone] = React.useState(first === "phone" ? "" : "9999900001");
  const [signedIn, setSignedIn] = React.useState(first !== "phone" && first !== "code");
  const [car, setCar] = React.useState<Vehicle | null>(null);
  const [at, setAt] = React.useState(0);
  const [open, setOpen] = React.useState(__DEV__ && params.open === "1");
  const [favs, setFavs] = React.useState<string[]>([]);
  const [key, setKey] = React.useState(0);
  const [cardH, setCardH] = React.useState(0);

  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const top = Math.max(inset.top, margin);
  const bottom = margin;
  const mapView = React.useRef(null);
  const c = CHARGERS[at];
  const browsing = step === "chargers" || step === "amount";

  React.useEffect(() => {
    if (step !== "finding") return;
    const t = setTimeout(() => setStep("chargers"), 2600);
    return () => clearTimeout(t);
  }, [step]);

  const pins = React.useMemo(() => (browsing ? CHARGERS.map((x) => ({ id: x.id, lat: x.lat, lng: x.lng, state: x.state, label: `${x.site}, ${x.label}` })) : []), [browsing]);
  const focus = React.useMemo(() => (browsing ? { lat: c.lat, lng: c.lng, key } : null), [browsing, c, key]);
  const onPin = React.useCallback(async (id: string) => setAt(CHARGERS.findIndex((x) => x.id === id)), []);
  const fav = (id: string) => setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  const charge = () => {
    setOpen(false);
    setStep(signedIn ? "amount" : "phone");
  };

  // the buttons over the card ride on its top edge
  const edge = useSharedValue(0);
  React.useEffect(() => {
    edge.value = edge.value === 0 ? cardH : withSpring(cardH, spring.move);
  }, [cardH, edge]);
  const over = useAnimatedStyle(() => ({ bottom: bottom + edge.value + space.m }));

  const body = () => {
    switch (step) {
      case "phone":
        return <PhoneStep phone={phone} setPhone={setPhone} onNext={() => setStep("code")} onBrowse={() => setStep("finding")} />;
      case "code":
        return (
          <CodeStep
            phone={phone}
            onBack={() => setStep("phone")}
            onDone={() => {
              setSignedIn(true);
              setStep("you");
            }}
          />
        );
      case "you":
        return <YouStep onNext={() => setStep("vehicle")} />;
      case "vehicle":
        return <VehicleStep picked={car} onPick={setCar} onNext={() => setStep("finding")} />;
      case "finding":
        return <FindingStep />;
      case "chargers":
        return <ChargersStep list={CHARGERS} at={at} onAt={setAt} width={width - margin * 2} favs={favs} onFav={fav} onOpen={() => setOpen(true)} onCharge={charge} onDirections={directions} />;
      case "amount":
        return <AmountStep c={c} onClose={() => setStep("chargers")} onStart={() => later("The live charging screen")} onWallet={() => later("The wallet")} />;
    }
  };

  const map = <ChargeMap dom={{ scrollEnabled: false, style: StyleSheet.absoluteFill }} pins={pins} selected={browsing ? c.id : null} focus={focus} padTop={top + 60} padBottom={Math.min(cardH + 40, height * 0.6)} onPin={onPin} />;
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
        <Header top={top} actions={signedIn && (step === "finding" || browsing)} onSearch={() => later("Search")} onProfile={() => later("Your profile")} />
        {step === "chargers" ? (
          <Animated.View entering={FadeIn.delay(200).duration(260)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={[{ position: "absolute", right: margin, alignItems: "flex-end", gap: space.m }, over]}>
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
            c={c}
            top={top}
            bottom={Math.max(inset.bottom, margin)}
            fav={favs.includes(c.id)}
            onFav={() => fav(c.id)}
            onBack={() => setOpen(false)}
            onPrev={at > 0 ? () => setAt(at - 1) : undefined}
            onNext={at < CHARGERS.length - 1 ? () => setAt(at + 1) : undefined}
            onCharge={charge}
            onDirections={() => directions(c)}
            onProfile={() => later("Your profile")}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
