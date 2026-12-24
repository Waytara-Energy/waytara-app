import * as React from "react";
import { View } from "react-native";
import { X, Zap } from "lucide-react-native";
import { Button, Circle, Link, Press } from "@/ui/buttons";
import { Keypad, useShort } from "@/ui/keypad";
import { Bar, CarLine, PlugIn } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";
import { freeLeft, kwhFor, placeText, type Charger } from "@/data/chargers";
import type { Why } from "@/data/ending";
import { LIVE } from "@/data/live/on";
import { rupees } from "@/data/money";
import type { Vehicle } from "@/data/vehicles";

/** Why this charge cannot go on as long as the money lasts. */
export interface Cap {
  kwh: number;
  text: string;
  why?: Why;
}

/** Less than this is not worth starting for. */
const MIN_KWH = 0.5;

/** A site that is being set up: the payment is played through, and nothing is collected. */
export const TEST = "Test mode: no money is taken.";

/** The site and the charger, at the top of a step, with one thing on the right. */
export function Top({ c, children }: { c: Charger; children?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <T s="title3" numberOfLines={1}>
          {c.site}
        </T>
        <T s="footnote" c={color.text2} numberOfLines={1}>
          {placeText(c)}
        </T>
      </View>
      {children}
    </View>
  );
}

export function AmountStep({ c, car, cap, onCar, text, setText, plugged, onClose, onNext, ask }: { c: Charger; car: Vehicle | null; cap: Cap | null; onCar: () => void; text: string; setText: (v: string) => void; plugged: boolean; onClose: () => void; onNext: () => void; /** asking a private charger's owner: the button sends the request instead of paying */ ask?: { busy: boolean; error: string | null } }) {
  const [fresh, setFresh] = React.useState(true);
  // the driver types rupees, or the kWh they want; the payment is always whole rupees
  const [byKwh, setByKwh] = React.useState(false);
  const [units, setUnits] = React.useState("");
  const gap = useShort() ? space.m : space.xl;
  const amount = Number(text) || 0;
  const kwh = kwhFor(amount, c.price);
  const flip = (k: boolean) => {
    if (k === byKwh) return;
    if (k) setUnits(amount ? String(kwh) : "");
    setByKwh(k);
    setFresh(true);
  };
  // the server ends a charge for a booking, but not one that is paid by UPI for the own limit: more than the limit cannot be paid
  const over = LIVE && cap?.why === "limit" && kwh > cap.kwh;
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <Top c={c} />
      {car ? <CarLine car={car} onPress={onCar} /> : null}
      <View style={{ alignSelf: "center", flexDirection: "row", marginTop: gap, padding: 3, borderRadius: 18, backgroundColor: color.fill }}>
        {([false, true] as const).map((k) => (
          <Press key={String(k)} label={k ? "Enter kWh" : "Enter rupees"} buzz={false} onPress={() => flip(k)}>
            <View style={{ minWidth: 64, height: 30, paddingHorizontal: space.m, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: byKwh === k ? "rgba(255,255,255,0.16)" : "transparent" }}>
              <T s="subhead" c={byKwh === k ? color.text : color.text2} style={{ fontFamily: "Poppins_600SemiBold" }}>
                {k ? "kWh" : "₹"}
              </T>
            </View>
          </Press>
        ))}
      </View>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${amount} rupees, about ${kwh} kilowatt hours`} style={{ marginTop: space.m, marginBottom: gap }}>
        {byKwh ? (
          <T s="hero" center numberOfLines={1} adjustsFontSizeToFit c={units ? color.text : color.text3}>
            {units || "0"}
            <T s="title2" c={units ? color.text : color.text3}> kWh</T>
          </T>
        ) : (
          <T s="hero" center numberOfLines={1} adjustsFontSizeToFit c={text ? color.text : color.text3}>
            ₹{text || "0"}
          </T>
        )}
        <T s="subhead" center c={color.text2}>
          {byKwh ? `= ${rupees(amount)} at ${rupees(c.price)}/kWh` : `≈ ${kwh} kWh at ${rupees(c.price)}/kWh`}
        </T>
        {ask?.error ? (
          <T s="footnote" center c={color.amber} style={{ marginTop: space.xs }}>
            {ask.error}
          </T>
        ) : ask ? (
          <T s="footnote" center c={color.text3} style={{ marginTop: space.xs }}>
            The owner decides. Allowed, it is yours for 7 days.
          </T>
        ) : null}
        {cap && cap.kwh < kwh ? (
          <T s="footnote" center c={color.amber} style={{ marginTop: space.xs }}>
            {cap.text} {cap.kwh >= MIN_KWH && !over ? "The rest goes back to you." : ""}
          </T>
        ) : null}
      </View>
      <Keypad
        value={byKwh ? units : text}
        fresh={fresh}
        onChange={(v) => {
          setFresh(false);
          if (!byKwh) return setText(v);
          setUnits(v);
          // enough whole rupees for these kWh
          const n = Number(v) || 0;
          setText(n ? String(Math.min(10_000, Math.ceil(n * c.price - 1e-9))) : "");
        }}
      />
      <View style={{ flexDirection: "row", gap: space.m, marginTop: gap, marginHorizontal: space.l - pad }}>
        <Circle icon={X} label="Close" onPress={onClose} inCard at={52} />
        {ask ? (
          <Button title={ask.busy ? "Sending" : amount < 10 ? "At least ₹10" : kwh < 1 ? "At least 1 kWh" : kwh > 200 ? "At most 200 kWh" : "Send request"} disabled={ask.busy || amount < 10 || kwh < 1 || kwh > 200} onPress={onNext} style={{ flex: 1 }} />
        ) : cap && cap.kwh < MIN_KWH ? <Button title="Not possible now" disabled style={{ flex: 1 }} /> : over ? <Button title="More than your limit" disabled style={{ flex: 1 }} /> : amount < 10 ? <Button title="At least ₹10" disabled style={{ flex: 1 }} /> : plugged ? <Button title={`Pay ${rupees(amount)}`} onPress={onNext} style={{ flex: 1 }} /> : <PlugIn />}
      </View>
    </View>
  );
}

/** What was paid for and not used yet: nothing to choose, only to plug in. */
export function PaidStep({ c, plugged, onClose, onStart }: { c: Charger; plugged: boolean; onClose: () => void; onStart: () => void }) {
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <Top c={c} />
      <View accessible style={{ marginVertical: space.xl }}>
        <T s="hero" center>
          {c.waiting?.kwh.toFixed(1)}
          <T s="title2"> kWh</T>
        </T>
        <T s="subhead" center c={color.text2}>
          paid already, {rupees(c.waiting?.paid ?? 0)}
        </T>
      </View>
      <T s="footnote" c={color.text2} center>
        Start within 10 minutes of paying. After that the money goes back to you by itself.
      </T>
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.xl, marginHorizontal: space.l - pad }}>
        <Circle icon={X} label="Close" onPress={onClose} inCard at={52} />
        {plugged ? <Button title="Start charging" icon={Zap} onPress={onStart} style={{ flex: 1 }} /> : <PlugIn />}
      </View>
    </View>
  );
}

const GIVEN = { access: "free for you", free: "free for every driver", family: "from your family's account" } as const;

/** Where this number has free kWh, or the site writes them on a monthly bill: no amount and no payment, only what is left. `onPay`: an amount instead. */
export function AllowanceStep({ c, car, cap, onCar, plugged, onClose, onStart, onPay }: { c: Charger; car: Vehicle | null; cap: Cap | null; onCar: () => void; plugged: boolean; onClose: () => void; onStart: (kwh: number | null) => void; onPay?: () => void }) {
  const f = c.free!;
  const left = freeLeft(f);
  const given = f.bill === undefined ? GIVEN[f.from ?? "access"] : `on the site's monthly bill, ${rupees(f.bill)}/kWh`;
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <Top c={c} />
      {car ? <CarLine car={car} onPress={onCar} /> : null}
      <View accessible accessibilityLabel={left === null ? `As much as your car takes, ${given}` : `${left} kilowatt hours today, ${given}`} style={{ marginVertical: space.xl }}>
        {left === null ? (
          <T s="title2" center>
            As much as your car takes
          </T>
        ) : (
          <T s="hero" center>
            {Math.floor(left * 10) / 10}
            <T s="title2"> kWh</T>
          </T>
        )}
        <T s="subhead" center c={color.text2}>
          {given}
          {left === null || f.bill !== undefined ? "" : " today"}
        </T>
      </View>
      <View style={{ gap: space.l }}>
        {f.day === null ? null : <Bar label="Today" used={f.dayUsed} of={f.day} />}
        {f.month === null ? null : <Bar label="This month" used={f.monthUsed} of={f.month} />}
      </View>
      <T s="footnote" c={color.text2} style={{ marginTop: space.l }}>
        {left === null ? "Charging stops when your car is full." : `Charging stops when ${f.bill === undefined ? "the free kWh" : "these kWh"} are used.`} {left !== null && f.more !== false && !c.noPrice ? `More costs ${rupees(c.price)}/kWh.` : ""} {cap && (left === null || cap.kwh < left) ? cap.text : ""}
      </T>
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.xl, marginHorizontal: space.l - pad }}>
        <Circle icon={X} label="Close" onPress={onClose} inCard at={52} />
        {plugged ? <Button title="Start charging" icon={Zap} onPress={() => onStart(left)} style={{ flex: 1 }} /> : <PlugIn />}
      </View>
      {onPay ? <Link title="Pay for an amount instead" onPress={onPay} /> : null}
    </View>
  );
}
