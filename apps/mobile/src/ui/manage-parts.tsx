import * as React from "react";
import { View } from "react-native";
import { ChevronRight, LockKeyhole, Star } from "lucide-react-native";
import { sessionNow, STATUS, type MCharger, type Status } from "@/data/manage";
import { rupees } from "@/data/money";
import { Press } from "./buttons";
import { useNow } from "./now";
import { Empty, Page } from "./page";
import { T } from "./text";
import { color, pad, radius, space } from "./tokens";

// The parts the management screens share, in the app's look.

// getters: read when drawn, so they follow the look
export const TINT = { get green() { return color.greenText; }, get blue() { return color.me; }, get amber() { return color.amber; }, get grey() { return color.text3; }, get red() { return color.red; } };
export const statusTint = (s: Status) => TINT[STATUS[s].tint];

/** A charger's state: a dot and its word. */
export function StatusPill({ status }: { status: Status }) {
  const tint = statusTint(status);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: color.fill }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tint }} />
      <T s="caption" c={tint}>
        {STATUS[status].title}
      </T>
    </View>
  );
}

/** A big rounded card, as the wallet's balance. */
export function Card({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[{ padding: pad, borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }, style]}>{children}</View>;
}

/** A number with its name under it, in a row of three or four. */
export function Stat({ value, label, tint }: { value: string; label: string; tint?: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, alignItems: "center", paddingVertical: space.m, borderRadius: radius.inner, backgroundColor: color.fill }}>
      <T s="title3" c={tint ?? color.text} style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </T>
      <T s="caption" c={color.text2} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

/** One charger in a list: its state, and what it does right now. */
export function ChargerRow({ c, onPress }: { c: MCharger; onPress: () => void }) {
  const now = useNow(c.session ? 5000 : 60_000);
  const live = c.session ? sessionNow(c.session, c.price, now) : null;
  const sub = live && c.session ? `${c.session.who} · ${live.kwh.toFixed(1)} kWh · ${live.minutes} min` : (c.note ?? `${c.kw} kW ${c.plug} · ₹${c.price}/kWh${c.public ? "" : " · Private"}`);
  return (
    <Press label={`${c.name}, ${STATUS[c.status].title}, ${sub}`} onPress={onPress} buzz={false}>
      <View style={{ minHeight: 68, flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: statusTint(c.status) }} />
        <View style={{ flex: 1 }}>
          <T s="headline" numberOfLines={1}>
            {c.name}
          </T>
          <T s="footnote" c={c.status === "fault" ? color.red : color.text2} numberOfLines={1}>
            {sub}
          </T>
        </View>
        {live ? (
          <T s="headline" c={TINT.blue} style={{ fontVariant: ["tabular-nums"] }}>
            {c.session?.by === "Free" ? "Free" : rupees(live.cost)}
          </T>
        ) : (
          <StatusPill status={c.status} />
        )}
        <ChevronRight size={18} color={color.text3} />
      </View>
    </Press>
  );
}

/** Stars out of five. */
export function Stars({ n, at = 14 }: { n: number; at?: number }) {
  return (
    <View accessible accessibilityLabel={`${Math.round(n * 10) / 10} of 5 stars`} style={{ flexDirection: "row", gap: 2 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={at} color={color.amber} fill={i <= Math.round(n) ? color.amber : "none"} />
      ))}
    </View>
  );
}

/** A row of choices that may be wider than the screen. */
export function Chips({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s }}>{children}</View>;
}

/** A small heading with an optional count, above what belongs to it. */
export function Heading({ title, note }: { title: string; note?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginHorizontal: space.xs }}>
      <T s="headline" accessibilityRole="header">
        {title}
      </T>
      {note ? (
        <T s="footnote" c={color.text2}>
          {note}
        </T>
      ) : null}
    </View>
  );
}

export const when = (t: number, now = Date.now()) => {
  const d = new Date(t);
  const today = new Date(now);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (same(d, today)) return `Today, ${time}`;
  const y = new Date(now - 86_400_000);
  if (same(d, y)) return `Yesterday, ${time}`;
  const tm = new Date(now + 86_400_000);
  if (same(d, tm)) return `Tomorrow, ${time}`;
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${time}`;
};

/** A page this person may not open (they typed its address, or it was taken from them). */
export function NotYours({ title = "Not for you" }: { title?: string }) {
  return (
    <Page back="/manage" title={title}>
      <Empty icon={LockKeyhole} title="Not one of yours" text="Your role does not show this. Ask your site's owner or WayTara if you need it." />
    </Page>
  );
}
