import { View } from "react-native";
import { clockText, EARLY_MIN, holdEnd, MIN, type Booking } from "@/data/booking";
import { carName } from "@/data/vehicles";
import { T } from "@/ui/text";
import { color, radius, space } from "@/ui/tokens";

// The pieces the bookings list and one booking's page share: the date as a small calendar leaf, the state as a coloured word, and the lines.

const WEEK = new Intl.DateTimeFormat("en-IN", { weekday: "short" });
const MONTH = new Intl.DateTimeFormat("en-IN", { month: "short" });
const LONG_DAY = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" });
const STAMP = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Thursday, 25 December */
export const longDay = (t: number) => LONG_DAY.format(t);
/** Tue, 24 Dec, 4:12 pm */
export const stampText = (t: number) => STAMP.format(t).replace(/ /g, " ").replace(/\b(AM|PM)\b/, (m) => m.toLowerCase());
/** 1 – 2 pm, 1:30 – 3 pm */
export const spanText = (b: Booking) => `${clockText(b.start).replace(/ (am|pm)$/, (m) => (clockText(b.end).endsWith(m.trim()) ? "" : m))} – ${clockText(b.end)}`;
/** 30 min, 1 hr, 1 hr 30 min, 2 hrs */
export function lengthText(b: Booking) {
  const m = Math.round((b.end - b.start) / MIN);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} ${h === 1 ? "hr" : "hrs"}${m % 60 ? ` ${m % 60} min` : ""}`;
}
/** DC 1 · CCS2 · 60 kW */
export const chargerLine = (b: Booking) => [b.c.label, b.c.plug, b.c.kw && `${b.c.kw} kW`].filter(Boolean).join(" · ");
/** Tata Nexon EV · TN 46 BK 4048 */
export const carLine = (b: Booking) => [carName(b.car), b.car.plate].filter(Boolean).join(" · ");

export type Status = { word: string; ink: string; bg: string };
/** Where a booking stands now, as a short word in its colour. */
export function statusOf(b: Booking, now: number): Status {
  if (b.state === "booked") {
    if (now >= b.start - EARLY_MIN * MIN && now < holdEnd(b)) return { word: "Now", ink: color.greenText, bg: color.greenFill };
    const m = Math.round((b.start - now) / MIN);
    const word = m < 60 ? `In ${Math.max(1, m)} min` : m < 24 * 60 ? `In ${Math.round(m / 60)} h` : `In ${Math.round(m / 1440)} d`;
    return { word, ink: color.text, bg: color.fill };
  }
  if (b.state === "used") return { word: "Charged", ink: color.greenText, bg: color.greenFill };
  if (b.state === "missed") return { word: "Missed", ink: color.amber, bg: color.amberFill };
  return { word: b.why === "moved" ? "Moved" : "Cancelled", ink: color.text2, bg: color.fill };
}
/** Why it ended, in a line. */
export function endedText(b: Booking): string | null {
  if (b.state === "used") return "You charged on this booking.";
  if (b.state === "missed") return "Cancelled: charging did not start within 10 minutes of the time.";
  if (b.state === "cancelled") return b.why === "moved" ? "Moved to another time." : b.why === "site" ? "Cancelled by the site." : "You cancelled it.";
  return null;
}

export function Pill({ s }: { s: Status }) {
  return (
    <View style={{ paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: "center", backgroundColor: s.bg }}>
      <T s="caption" c={s.ink} style={{ fontFamily: "Poppins_600SemiBold" }} maxFontSizeMultiplier={1.2}>
        {s.word}
      </T>
    </View>
  );
}

/** The date as a small calendar leaf: THU / 25 / DEC. */
export function DateTile({ t, on }: { t: number; on?: boolean }) {
  const ink = on ? color.greenText : color.text;
  return (
    <View accessible={false} style={{ width: 52, paddingVertical: space.xs + 2, alignItems: "center", borderRadius: radius.inner - 4, borderCurve: "continuous", backgroundColor: on ? color.greenFill : color.fill }}>
      <T s="caption" c={on ? color.greenText : color.text3} style={{ fontFamily: "Poppins_600SemiBold", letterSpacing: 0.5 }} maxFontSizeMultiplier={1.1}>
        {WEEK.format(t).toUpperCase()}
      </T>
      <T s="title3" c={ink} style={{ lineHeight: 26 }} maxFontSizeMultiplier={1.1}>
        {new Date(t).getDate()}
      </T>
      <T s="caption" c={on ? color.greenText : color.text3} maxFontSizeMultiplier={1.1}>
        {MONTH.format(t)}
      </T>
    </View>
  );
}
