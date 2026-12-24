import { View } from "react-native";
import { Clock, Lock, X } from "lucide-react-native";
import { ASK_MINUTES, type PrivateCharger } from "@/data/scan";
import { rupees } from "@/data/money";
import type { Charger } from "@/data/chargers";
import { Button, Circle } from "@/ui/buttons";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";

/** A private charger as a charger the card's amount screen can show: the price, the place, AC or DC. */
export function asCharger(p: PrivateCharger): Charger {
  return {
    id: p.id, code: "", site: p.site, label: p.name, area: p.area, lat: p.lat ?? 0, lng: p.lng ?? 0, km: 0, kw: p.kw, price: p.price,
    state: "free", current: p.current === "dc" ? "DC" : "AC", plug: "", connectors: 1, mount: "", facilities: [], private: true,
  };
}

function Head({ p }: { p: PrivateCharger }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, minHeight: 48 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.08)" }}>
        <Lock size={18} color={color.text} strokeWidth={2} />
      </View>
      <View style={{ flex: 1 }}>
        <T s="title3" numberOfLines={1}>
          {p.site}
        </T>
        <T s="footnote" c={color.text2} numberOfLines={1}>
          {[p.name, p.area, `${p.current === "dc" ? "DC" : "AC"} ${p.kw} kW`].filter(Boolean).join(" · ")}
        </T>
      </View>
    </View>
  );
}

// getters: read when drawn, so they follow the look
const box = { marginTop: space.l, padding: space.l, gap: space.xs, borderRadius: radius.inner, borderCurve: "continuous", get backgroundColor() { return color.well; }, borderWidth: 0.5, get borderColor() { return color.line; } } as const;

/** Scanned or opened by a number not on its list: it says so, and offers the nearest charger or to ask the owner. */
export function PrivateStep({ p, onNearest, onAsk, onClose }: { p: PrivateCharger; onNearest: () => void; onAsk: () => void; onClose: () => void }) {
  const said = p.last === "declined" ? "The owner did not allow your last request." : p.last === "expired" ? `The owner did not answer your last request within ${ASK_MINUTES} minutes.` : null;
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <Head p={p} />
      <View style={box}>
        <T s="headline">This is a private charger</T>
        <T s="subhead" c={color.text2}>
          You don&apos;t have access to charge your car here. Find the nearest charger, or ask the owner for access.
        </T>
        {said ? (
          <T s="footnote" c={color.amber} style={{ marginTop: space.xs }}>
            {said}
          </T>
        ) : null}
      </View>
      <View style={{ gap: space.m, marginTop: space.xl }}>
        <Button title="Find the nearest charger" onPress={onNearest} />
        <View style={{ flexDirection: "row", gap: space.m }}>
          <Circle icon={X} label="Close" onPress={onClose} inCard at={52} />
          <Button title={said ? "Ask again" : "Request access"} icon={Lock} quiet onPress={onAsk} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}

/** Asked: waiting for the owner, like a booking. It runs out by itself when they do not answer. */
export function AskWaitStep({ p, now, onCancel, onNearest, onClose }: { p: PrivateCharger; now: number; onCancel: () => void; onNearest: () => void; onClose: () => void }) {
  const a = p.asked;
  const left = a ? Math.max(0, Math.ceil((a.at + ASK_MINUTES * 60_000 - now) / 60_000)) : 0;
  const what = a ? (a.amount ? `${rupees(a.amount)}, about ${(Math.round(a.kwh * 10) / 10).toString()} kWh` : `${Math.round(a.kwh * 10) / 10} kWh`) : "";
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <Head p={p} />
      <View accessible accessibilityLiveRegion="polite" style={[box, { flexDirection: "row", alignItems: "center", gap: space.m }]}>
        <Clock size={24} color={color.amber} strokeWidth={1.8} />
        <View style={{ flex: 1, gap: 2 }}>
          <T s="headline">Waiting for approval</T>
          <T s="subhead" c={color.text2}>
            You asked for {what}.
          </T>
          <T s="footnote" c={color.text3}>
            {left > 0 ? `We tell you when the owner answers. The request runs out in ${left} min.` : "The request runs out now."}
          </T>
        </View>
      </View>
      <View style={{ gap: space.m, marginTop: space.xl }}>
        <Button title="Find the nearest charger" onPress={onNearest} />
        <View style={{ flexDirection: "row", gap: space.m }}>
          <Circle icon={X} label="Close" onPress={onClose} inCard at={52} />
          <Button title="Cancel request" quiet onPress={onCancel} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}
