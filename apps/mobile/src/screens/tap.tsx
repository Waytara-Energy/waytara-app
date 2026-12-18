import * as React from "react";
import { View } from "react-native";
import { ScanFace, SmartphoneNfc, X, Zap } from "lucide-react-native";
import type { Charger } from "@/data/chargers";
import { rupees } from "@/data/money";
import type { Job } from "@/data/store";
import { TAP_WAIT, type TapSet } from "@/data/tap";
import type { Vehicle } from "@/data/vehicles";
import { Button, Circle, Link } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { Badge, CarLine, PlugIn } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";
import { unlock, useUnlockName } from "@/ui/unlock";
import { Top, type Cap } from "./amount";

/** The phone was held to a charger: what was chosen before, and then only the check that was chosen. */
export function TapStep({ c, car, set, job, can, cap, plugged, onCar, onClose, onStart, onOther, onPay }: { c: Charger; car: Vehicle | null; set: TapSet; job: Job & { kwh: number }; can: number; cap: Cap | null; plugged: boolean; onCar: () => void; onClose: () => void; onStart: () => void; onOther: () => void; onPay: () => void }) {
  const name = useUnlockName();
  const free = job.by === "free";
  const short = !free && can < job.paid;
  const blocked = !!cap && cap.kwh < 0.5;
  const ready = plugged && !short && !blocked;
  const [left, setLeft] = React.useState(TAP_WAIT);
  /** the countdown was stopped, or the phone has no lock: a press is needed */
  const [press, setPress] = React.useState(false);
  const [note, setNote] = React.useState("");
  const asking = React.useRef(false);

  const check = async () => {
    if (asking.current) return;
    asking.current = true;
    setNote("");
    const r = await unlock(`Charge at ${c.site}`);
    asking.current = false;
    if (r === "yes") return onStart();
    haptic.bad();
    if (r === "none") setPress(true);
    setNote(r === "none" ? "Your phone has no screen lock, so press Start." : "That did not work. Nothing was started.");
  };
  // as soon as the car is plugged in, the phone asks by itself
  const begin = React.useEffectEvent(() => void check());
  const mode = press ? "press" : set.start;
  React.useEffect(() => {
    if (ready && mode === "unlock") begin();
  }, [ready, mode]);
  const go = React.useEffectEvent(() => onStart());
  React.useEffect(() => {
    if (!ready || mode !== "once") return;
    const t = setTimeout(() => {
      if (left > 1) setLeft(left - 1);
      else go();
    }, 1000);
    return () => clearTimeout(t);
  }, [ready, mode, left]);

  const kwh = Math.floor(job.kwh * 10 + 1e-9) / 10;
  const big = free ? `${kwh} kWh` : set.how === "units" ? `${set.units} kWh` : set.how === "full" ? "Until full" : rupees(job.paid);
  const sub = free ? "free for you today" : set.how === "units" ? `${rupees(job.paid)} from your wallet` : set.how === "full" ? `at most ${rupees(job.paid)} from your wallet` : `≈ ${kwh} kWh, from your wallet`;
  return (
    <View style={{ padding: pad, paddingBottom: space.s }}>
      <Top c={c}>
        <Circle icon={X} label="Close" onPress={onClose} inCard />
      </Top>
      {car ? <CarLine car={car} onPress={onCar} /> : null}
      <View accessible style={{ marginVertical: space.xl }}>
        <T s="hero" center numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 56, lineHeight: 68 }}>
          {big}
        </T>
        <T s="subhead" center c={color.text2}>
          {sub}
        </T>
        {cap && cap.kwh < job.kwh ? (
          <T s="footnote" center c={color.amber} style={{ marginTop: space.xs }}>
            {cap.text}
          </T>
        ) : null}
      </View>
      <T s="footnote" center accessibilityLiveRegion="polite" c={note || short ? color.amber : color.text2} style={{ minHeight: 18 }}>
        {note || (short ? `Your wallet has ${rupees(Math.max(0, can))}. This needs ${rupees(job.paid)}.` : !plugged ? "Then it goes on by itself." : mode === "once" ? `Starts in ${left} ${left === 1 ? "second" : "seconds"}` : mode === "unlock" ? `${name[0].toUpperCase()}${name.slice(1)} starts the charge.` : "What you do not use stays in your wallet.")}
      </T>
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.m, marginHorizontal: space.l - pad }}>
        {blocked ? (
          <Button title="Not possible now" disabled style={{ flex: 1 }} />
        ) : short ? (
          <Button title="Pay another way" onPress={onPay} style={{ flex: 1 }} />
        ) : !plugged ? (
          <PlugIn />
        ) : mode === "unlock" ? (
          <Button title={`Start with ${name}`} icon={ScanFace} onPress={() => void check()} style={{ flex: 1 }} />
        ) : mode === "once" ? (
          <>
            <Button title="Stop" quiet onPress={() => setPress(true)} style={{ flex: 1 }} />
            <Button title="Start now" onPress={onStart} style={{ flex: 1 }} />
          </>
        ) : (
          <Button title="Start charging" icon={Zap} onPress={onStart} style={{ flex: 1 }} />
        )}
      </View>
      {free ? <View style={{ height: space.s }} /> : <Link title="Another amount" onPress={onOther} />}
    </View>
  );
}

/** The first time a phone is held to a charger. */
export function TapNewStep({ c, onSet, onNot }: { c: Charger; onSet: () => void; onNot: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ padding: pad, paddingBottom: space.l }}>
      <Badge icon={SmartphoneNfc} at={56} bg={color.green} />
      <T s="title2" style={{ marginTop: space.l }}>
        Charge with one tap
      </T>
      <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
        Choose once how much you charge and how it starts. After that, holding your phone to {c.site} or any other WayTara charger is enough.
      </T>
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.xl, marginHorizontal: space.l - pad }}>
        <Button title="Not now" quiet onPress={onNot} style={{ flex: 1 }} />
        <Button title="Set it up" onPress={onSet} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

