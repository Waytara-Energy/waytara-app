import * as React from "react";
import { View } from "react-native";
import { X, Zap } from "lucide-react-native";
import { Button, Circle, Link, Press } from "@/ui/buttons";
import { Keypad, useShort } from "@/ui/keypad";
import { Bar, CarLine, PlugIn } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";
import { type Charger, freeLeft, kwhFor } from "@/data/chargers";
import { isPlug, PlugIcon } from "@/ui/plug-face";
import { KindIcon, kindOf } from "@/ui/charger-kind";
import type { Why } from "@/data/ending";
import { LIVE } from "@/data/live/on";
import { gstPct, rupees, withGst } from "@/data/money";
import { carName, type Vehicle } from "@/data/vehicles";

/** Why this charge cannot go on as long as the money lasts. */
export interface Cap {
  kwh: number;
  text: string;
  why?: Why;
}

/** Less than this is not worth starting for. */
const MIN_KWH = 0.5;
/** The least a driver can ask for, in each way of entering it. */
const LEAST = { rs: 10, kwh: 1, pct: 5 } as const;

/** A site that is being set up: the payment is played through, and nothing is collected. */
export const TEST = "Test mode: no money is taken.";

/** The plug chosen, small, for the top right of a step: its drawing, its name, AC or DC and the power. */
export function PlugTag({ c }: { c: Charger }) {
  return (
    <View accessible accessibilityLabel={[c.plug, c.current, c.kw && `${c.kw} kilowatts`].filter(Boolean).join(", ")} style={{ flexDirection: "row", alignItems: "center", gap: space.s, paddingLeft: space.s, paddingRight: space.m, paddingVertical: 6, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.well, borderWidth: 0.5, borderColor: color.line }}>
      {c.plug && isPlug(c.plug) ? <PlugIcon plug={c.plug} at={28} /> : <KindIcon kind={kindOf(c)} at={26} ink={color.text} />}
      <View>
        <T s="footnote" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold", lineHeight: 18 }}>
          {c.plug || c.current}
        </T>
        <T s="caption" c={color.text2} numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ lineHeight: 15 }}>
          {[c.current, c.kw && `${c.kw} kW`].filter(Boolean).join(" · ")}
        </T>
      </View>
    </View>
  );
}

/** The site's name at the top of a step (the car under it, when given), and the plug on the right. */
export function Top({ c, below, children }: { c: Charger; below?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <T s="title3" numberOfLines={1}>
          {c.site}
        </T>
        {below}
      </View>
      {children ?? <PlugTag c={c} />}
    </View>
  );
}

export function AmountStep({ c, car, cap, onCar, text, setText, plugged, onClose, onNext, ask }: { c: Charger; car: Vehicle | null; cap: Cap | null; onCar: () => void; text: string; setText: (v: string) => void; plugged: boolean; onClose: () => void; onNext: () => void; /** asking a private charger's owner: the button sends the request instead of paying */ ask?: { busy: boolean; error: string | null } }) {
  const [fresh, setFresh] = React.useState(true);
  // the driver types rupees, the kWh they want, or (on a DC charger, for a car whose battery size is known) how much of the battery to add; the payment is always whole rupees
  const [mode, setMode] = React.useState<"rs" | "kwh" | "pct">("rs");
  const byKwh = mode !== "rs";
  const [units, setUnits] = React.useState("");
  const pctOk = c.current === "DC" && !!car?.kwh;
  const modes: ("rs" | "kwh" | "pct")[] = pctOk ? ["rs", "kwh", "pct"] : ["rs", "kwh"];
  const next = modes[(modes.indexOf(mode) + 1) % modes.length];
  React.useEffect(() => {
    if (mode === "pct" && !pctOk) setMode("rs");
  }, [mode, pctOk]);
  const gap = useShort() ? space.m : space.xl;
  // what is typed is the energy before tax; the wallet pays it with the GST on top
  const amount = Number(text) || 0;
  const total = withGst(amount, gstPct(c.gst));
  const kwh = kwhFor(amount, c.price);
  const typed = byKwh ? Number(units) || 0 : amount;
  const least = LEAST[mode];
  const low = typed < least || (mode !== "rs" && kwh < LEAST.kwh) || amount < LEAST.rs;
  const leastText = mode === "rs" ? `At least ₹${LEAST.rs}` : mode === "kwh" ? `At least ${LEAST.kwh} kWh` : `At least ${LEAST.pct}%`;
  const flip = (m: "rs" | "kwh" | "pct") => {
    if (m === mode) return;
    if (m === "kwh") setUnits(amount ? String(kwh) : "");
    if (m === "pct") setUnits(amount && car?.kwh ? String(Math.min(100, Math.round((kwh / car.kwh) * 100))) : "");
    setMode(m);
    setFresh(true);
  };
  // the server ends a charge for a booking, but not one that is paid by UPI for the own limit: more than the limit cannot be paid
  const over = LIVE && cap?.why === "limit" && kwh > cap.kwh;
  // not more than the car's battery holds; 200 kWh when its size is not known
  const most = car?.kwh ? Math.ceil(car.kwh) : 200;
  const tooMuch = kwh > most;
  const mostText = `At most ${most} kWh`;
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <Top c={c} below={car ? <CarLine car={car} onPress={onCar} /> : null} />
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${amount} rupees, about ${kwh} kilowatt hours`} style={{ marginTop: gap + space.m, marginBottom: gap }}>
        {byKwh ? (
          <T s="hero" center numberOfLines={1} adjustsFontSizeToFit c={units ? color.text : color.text3}>
            {mode === "pct" ? "+" : ""}
            {units || "0"}
            <T s="title2" c={units ? color.text : color.text3}>{mode === "pct" ? "%" : " kWh"}</T>
          </T>
        ) : (
          <T s="hero" center numberOfLines={1} adjustsFontSizeToFit c={text ? color.text : color.text3}>
            ₹{text || "0"}
          </T>
        )}
        <T s="subhead" center c={color.text2}>
          {!typed ? `Enter at least ${mode === "rs" ? `₹${LEAST.rs}` : mode === "kwh" ? `${LEAST.kwh} kWh` : `${LEAST.pct}%`}` : mode === "pct" ? `of the battery ≈ ${kwh} kWh = ${rupees(amount)}` : byKwh ? `= ${rupees(amount)} at ${rupees(c.price)}/kWh` : `≈ ${kwh} kWh at ${rupees(c.price)}/kWh`}
        </T>
        {typed && low ? (
          <T s="footnote" center c={color.amber} style={{ marginTop: space.xs }}>
            {leastText}
          </T>
        ) : tooMuch ? (
          <T s="footnote" center c={color.amber} style={{ marginTop: space.xs }}>
            {car?.kwh ? `The ${carName(car)} holds about ${most} kWh` : mostText}
          </T>
        ) : null}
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
          // a share of the battery: whole per cent, at most all of it
          if (mode === "pct" && (v.includes(".") || Number(v) > 100)) return;
          setUnits(v);
          // enough whole rupees for these kWh
          const n = mode === "pct" ? ((Number(v) || 0) / 100) * (car?.kwh ?? 0) : Number(v) || 0;
          setText(n ? String(Math.min(10_000, Math.ceil(n * c.price * 100 - 1e-6) / 100)) : "");
        }}
      />
      <View style={{ flexDirection: "row", gap: space.m, marginTop: gap, marginHorizontal: space.l - pad }}>
        <Circle icon={X} label="Close" onPress={onClose} inCard at={52} />
        {/* one button for the other ways to enter it: it names the next one (kWh, then % on a DC charger, then ₹ again) */}
        <Press label={next === "rs" ? "Enter rupees instead" : next === "kwh" ? "Enter kWh instead" : "Enter a share of the battery instead"} onPress={() => flip(next)}>
          <View style={{ height: 52, minWidth: 64, paddingHorizontal: space.m, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: color.fill }}>
            <T s="subhead" style={{ fontFamily: "Poppins_600SemiBold" }}>
              {next === "rs" ? "₹" : next === "kwh" ? "kWh" : "%"}
            </T>
          </View>
        </Press>
        {ask ? (
          <Button title={ask.busy ? "Sending" : low ? leastText : tooMuch ? mostText : "Send request"} disabled={ask.busy || low || tooMuch} onPress={onNext} style={{ flex: 1 }} />
        ) : cap && cap.kwh < MIN_KWH ? <Button title="Not possible now" disabled style={{ flex: 1 }} /> : over ? <Button title="More than your limit" disabled style={{ flex: 1 }} /> : low ? <Button title={leastText} disabled style={{ flex: 1 }} /> : tooMuch ? <Button title={mostText} disabled style={{ flex: 1 }} /> : plugged ? <Button title={`Pay ${rupees(total)}`} onPress={onNext} style={{ flex: 1 }} /> : <PlugIn />}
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
      <Top c={c} below={car ? <CarLine car={car} onPress={onCar} /> : null} />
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
