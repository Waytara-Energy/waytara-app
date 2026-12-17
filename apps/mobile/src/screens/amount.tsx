import * as React from "react";
import { View } from "react-native";
import { Wallet, X, Zap } from "lucide-react-native";
import { Button, Circle } from "@/ui/buttons";
import { Keypad, useShort } from "@/ui/keypad";
import { Bar, CarLine, PlugIn } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";
import { kwhFor, type Charger } from "@/data/chargers";
import { rupees } from "@/data/money";
import type { Vehicle } from "@/data/vehicles";

/** Why this charge cannot go on as long as the money lasts. */
export interface Cap {
  kwh: number;
  text: string;
}

/** Less than this is not worth starting for. */
const MIN_KWH = 0.5;

/** The site and the charger, at the top of a step, with one thing on the right. */
export function Top({ c, children }: { c: Charger; children?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <T s="title3" numberOfLines={1}>
          {c.site}
        </T>
        <T s="footnote" c={color.text2} numberOfLines={1}>
          {c.label}, {c.area}
        </T>
      </View>
      {children}
    </View>
  );
}

export function AmountStep({ c, car, cap, onCar, text, setText, plugged, onClose, onNext, onWallet }: { c: Charger; car: Vehicle | null; cap: Cap | null; onCar: () => void; text: string; setText: (v: string) => void; plugged: boolean; onClose: () => void; onNext: () => void; onWallet: () => void }) {
  const [fresh, setFresh] = React.useState(true);
  const gap = useShort() ? space.m : space.xl;
  const amount = Number(text) || 0;
  const kwh = kwhFor(amount, c.price);
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <Top c={c}>
        <Circle icon={Wallet} label="Wallet" onPress={onWallet} inCard />
      </Top>
      {car ? <CarLine car={car} onPress={onCar} /> : null}
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${amount} rupees, about ${kwh} kilowatt hours`} style={{ marginVertical: gap }}>
        <T s="hero" center numberOfLines={1} adjustsFontSizeToFit c={text ? color.text : color.text3}>
          ₹{text || "0"}
        </T>
        <T s="subhead" center c={color.text2}>
          ≈ {kwh} kWh at {rupees(c.price)}/kWh
        </T>
        {cap && cap.kwh < kwh ? (
          <T s="footnote" center c={color.amber} style={{ marginTop: space.xs }}>
            {cap.text} {cap.kwh >= MIN_KWH ? "The rest goes back to you." : ""}
          </T>
        ) : null}
      </View>
      <Keypad
        value={text}
        fresh={fresh}
        onChange={(v) => {
          setFresh(false);
          setText(v);
        }}
      />
      <View style={{ flexDirection: "row", gap: space.m, marginTop: gap, marginHorizontal: space.l - pad }}>
        <Circle icon={X} label="Close" onPress={onClose} inCard at={52} />
        {cap && cap.kwh < MIN_KWH ? <Button title="Not possible now" disabled style={{ flex: 1 }} /> : amount < 10 ? <Button title="At least ₹10" disabled style={{ flex: 1 }} /> : plugged ? <Button title={`Pay ${rupees(amount)}`} onPress={onNext} style={{ flex: 1 }} /> : <PlugIn />}
      </View>
    </View>
  );
}

/** A private charger where this number has free kWh: no amount and no payment, only what is left. */
export function AllowanceStep({ c, car, cap, onCar, plugged, onClose, onStart }: { c: Charger; car: Vehicle | null; cap: Cap | null; onCar: () => void; plugged: boolean; onClose: () => void; onStart: (kwh: number) => void }) {
  const f = c.free!;
  const left = Math.min(f.day - f.dayUsed, f.month - f.monthUsed);
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <Top c={c} />
      {car ? <CarLine car={car} onPress={onCar} /> : null}
      <View accessible accessibilityLabel={`${left} kilowatt hours free today`} style={{ marginVertical: space.xl }}>
        <T s="hero" center>
          {left}
          <T s="title2"> kWh</T>
        </T>
        <T s="subhead" center c={color.text2}>
          free for you today
        </T>
      </View>
      <View style={{ gap: space.l }}>
        <Bar label="Today" used={f.dayUsed} of={f.day} />
        <Bar label="This month" used={f.monthUsed} of={f.month} />
      </View>
      <T s="footnote" c={color.text2} style={{ marginTop: space.l }}>
        Charging stops when the free kWh are used. More costs {rupees(c.price)}/kWh. {cap && cap.kwh < left ? cap.text : ""}
      </T>
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.xl, marginHorizontal: space.l - pad }}>
        <Circle icon={X} label="Close" onPress={onClose} inCard at={52} />
        {plugged ? <Button title="Start charging" icon={Zap} onPress={() => onStart(left)} style={{ flex: 1 }} /> : <PlugIn />}
      </View>
    </View>
  );
}
