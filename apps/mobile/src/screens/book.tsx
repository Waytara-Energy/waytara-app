import * as React from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { CalendarCheck, CalendarClock, CalendarX, ChevronRight, Info, Minus, Navigation, Plus, Trash2, X, Zap } from "lucide-react-native";
import { BOOKINGS_MAX, canStart, clockText, countText, dayName, daysFrom, EARLY_MIN, HOLD_MIN, holdEnd, LENGTHS, LONG_MAX, MIN, minutesForUnits, phaseOf, startAt, startsOf, whenText, type Booking, type Span } from "@/data/booking";
import { hoursOn, payPrice, type Charger } from "@/data/chargers";
import { gstPct, minutesText, rupees } from "@/data/money";
import { carName, type Vehicle } from "@/data/vehicles";
import { Button, Circle, Press } from "@/ui/buttons";
import { Glass } from "@/ui/glass";
import { haptic } from "@/ui/haptics";
import { useShort } from "@/ui/keypad";
import { useNow } from "@/ui/now";
import { Badge, CarLine, Chip } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, size, space, type } from "@/ui/tokens";
import { Top } from "./amount";
import { Progress } from "./charging";

const WEEKDAY = new Intl.DateTimeFormat("en-IN", { weekday: "short" });

/** height of half an hour in the calendar */
const HALF = 34;
/** room for the hours, left of the calendar */
const GUTTER = 58;
// your own booking on the calendar: blue; getters, read when drawn, so they follow the look
const MINE = { get bg() { return color.scheme === "dark" ? "rgba(96,165,250,0.24)" : "rgba(47,127,230,0.14)"; }, get edge() { return color.scheme === "dark" ? "#60A5FA" : "#2F7FE6"; }, get ink() { return color.scheme === "dark" ? "#BFDBFE" : "#1D4F99"; } };

/**
 * A day as in a calendar: grey is taken, blue is an own booking (pressing it opens it), green is the new one. How long it takes is chosen as a time or
 * as units; pressing the calendar puts it there. `own`: the bookings that are in the way; with `move` another time for that booking.
 */
export function BookStep({ c, car, move, taken, own, full, busy, onCar, onClose, onSee, onBook }: { /** it is being booked */ busy?: boolean; c: Charger; car: Vehicle | null; move?: Booking; taken: Span[]; own: Booking[]; full?: boolean; onCar: () => void; onClose: () => void; onSee: (id: string) => void; onBook: (s: Span) => void }) {
  const now = useNow(30_000);
  const days = daysFrom(now);
  const [day, setDay] = React.useState(() => Math.max(0, days.findLastIndex((d) => !!move && d <= move.start)));
  const [by, setBy] = React.useState<"time" | "units">("time");
  const [length, setLength] = React.useState(() => (move ? (move.end - move.start) / MIN : 60));
  // a charger without its power written down is counted as a slow one
  const kw = c.kw || 3.3;
  const most = Math.floor((kw * LONG_MAX) / 60);
  const [units, setUnits] = React.useState(() => String(Math.min(15, most)));
  const [at, setAt] = React.useState<number | null>(move?.start ?? null);
  const [no, setNo] = React.useState(false);

  const n = Math.min(most, Math.max(1, Number(units) || 1));
  const long = by === "time" ? length : minutesForUnits(n, kw);
  const kwh = by === "units" ? n : Math.round(((kw * long) / 60) * 10) / 10;
  const starts = startsOf(c, days[day], long, [...taken, ...own], now);
  const start = starts.find((x) => x.at === at && x.free)?.at;
  const same = !!move && start === move.start && long * MIN === move.end - move.start;
  const stop = !!full && !move;
  const price = c.noPrice ? "No price yet" : c.allowance ? "Free kWh first" : `About ${rupees(Math.round(kwh * payPrice(c)))} with GST`;
  const step = (d: number) => {
    haptic.pick();
    setUnits(String(Math.min(most, Math.max(1, n + d))));
    setNo(false);
  };
  const press = (half: number) => {
    const to = startAt(starts, half, long);
    if (to) haptic.pick();
    else haptic.bad();
    setNo(!to);
    if (to) setAt(to);
  };
  return (
    <View style={{ flex: 1, paddingTop: pad }}>
      <View style={{ paddingHorizontal: pad }}>
        <Top c={c}>
          <Circle icon={X} label="Close" onPress={onClose} inCard />
        </Top>
        {move ? (
          <T s="footnote" c={color.text2} style={{ marginTop: space.xs }}>
            Now {whenText(move.start, now).replace(/^To/, "to")} to {clockText(move.end)}, {carName(move.car)}
          </T>
        ) : car ? (
          <CarLine car={car} onPress={onCar} />
        ) : null}
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space.m }} contentContainerStyle={{ gap: space.s, paddingHorizontal: pad }}>
          {days.map((d, i) => {
            const on = i === day;
            const mine = own.some((b) => b.start < d + 1440 * MIN && b.end > d);
            return (
              <Press
                key={d}
                label={`${dayName(d, now)}${mine ? ", you have a booking" : ""}`}
                selected={on}
                buzz={false}
                onPress={() => {
                  haptic.pick();
                  setDay(i);
                  setAt(null);
                  setNo(false);
                }}
              >
                <View style={{ minWidth: 52, height: 60, paddingHorizontal: space.s, borderRadius: radius.inner, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: on ? color.text : color.fill }}>
                  <T s="caption" c={on ? color.bg : color.text2} maxFontSizeMultiplier={1.2}>
                    {i === 0 ? "Today" : WEEKDAY.format(d)}
                  </T>
                  <T s="headline" c={on ? color.bg : color.text} maxFontSizeMultiplier={1.2}>
                    {new Date(d).getDate()}
                  </T>
                  <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: mine ? MINE.edge : "transparent" }} />
                </View>
              </Press>
            );
          })}
        </ScrollView>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.s, marginTop: space.m, paddingLeft: pad }}>
          <View style={{ flexDirection: "row", height: size.tap, padding: 3, borderRadius: size.tap / 2, backgroundColor: color.fill }}>
            {(["time", "units"] as const).map((k) => (
              <Press
                key={k}
                label={k === "time" ? "Choose how long" : "Choose how many units"}
                selected={by === k}
                buzz={false}
                onPress={() => {
                  haptic.pick();
                  setBy(k);
                  setNo(false);
                }}
                style={{ height: size.tap - 6 }}
              >
                <View style={{ height: size.tap - 6, paddingHorizontal: space.m, borderRadius: size.tap / 2, justifyContent: "center", backgroundColor: by === k ? color.fillPressed : "transparent" }}>
                  <T s="footnote" c={by === k ? color.text : color.text2} maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold" }}>
                    {k === "time" ? "Time" : "Units"}
                  </T>
                </View>
              </Press>
            ))}
          </View>
          {by === "time" ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s, paddingRight: pad }}>
              {LENGTHS.map((m) => (
                <Chip
                  key={m}
                  title={minutesText(m)}
                  on={m === length}
                  onPress={() => {
                    setLength(m);
                    setNo(false);
                  }}
                />
              ))}
            </ScrollView>
          ) : (
            <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingRight: pad }}>
              <Circle icon={Minus} label="5 units less" onPress={() => step(-5)} inCard at={size.tap} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: size.tap, paddingHorizontal: space.m, borderRadius: size.tap / 2, backgroundColor: color.fill }}>
                <TextInput
                  accessibilityLabel={`Units to charge, at most ${most}`}
                  value={units}
                  onChangeText={(v) => {
                    setUnits(v.replace(/\D/g, "").slice(0, 3));
                    setNo(false);
                  }}
                  onBlur={() => setUnits(String(n))}
                  keyboardType="number-pad"
                  keyboardAppearance="dark"
                  returnKeyType="done"
                  selectTextOnFocus
                  maxFontSizeMultiplier={1.2}
                  selectionColor={color.greenText}
                  style={[{ minWidth: 34, width: 14 + units.length * 11, textAlign: "right", color: color.text, fontSize: type.headline.fontSize, fontFamily: type.headline.fontFamily, padding: 0 }, { outlineStyle: "none" } as object]}
                />
                <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.2}>
                  kWh
                </T>
              </View>
              <Circle icon={Plus} label="5 units more" onPress={() => step(5)} inCard at={size.tap} />
            </View>
          )}
        </View>
      </View>

      <Day key={days[day]} c={c} day={days[day]} now={now} taken={taken} own={own} pick={start ? { start, end: start + long * MIN } : null} text={`${kwh} kWh`} onPress={press} onSee={onSee} />

      <View style={{ padding: space.l, paddingTop: space.m, borderTopWidth: 1, borderTopColor: color.line, gap: space.m }}>
        {start ? (
          <View accessible style={{ flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: space.s }}>
            <View style={{ flex: 1 }}>
              <T s="subhead" numberOfLines={1} style={{ fontFamily: "Poppins_600SemiBold" }}>
                {whenText(start, now)} to {clockText(start + long * MIN)}
              </T>
              <T s="caption" c={color.text2} numberOfLines={1}>
                {by === "units" ? `${kwh} kWh take ${minutesText(Math.ceil((kwh / kw) * 60))}` : `Up to ${kwh} kWh`}
              </T>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <T s="subhead" style={{ fontFamily: "Poppins_600SemiBold" }}>
                {price}
              </T>
              <T s="caption" c={color.text2}>
                {`${c.allowance ? "then" : "at"} ${rupees(c.price)}/kWh${gstPct(c.gst) ? " + GST" : ""}`}
              </T>
            </View>
          </View>
        ) : (
          <T s="footnote" c={no ? color.amber : color.text2} center accessibilityLiveRegion="polite">
            {no ? `No room for ${minutesText(long)}. Try a shorter time.` : `Tap a start time.`}
          </T>
        )}
        <Button title={busy ? "Booking" : stop ? `${BOOKINGS_MAX} bookings is the most` : same ? "Choose another time" : start ? (move ? "Confirm the new time" : "Confirm booking, pay later") : "Choose a start time"} disabled={!start || same || stop || busy} onPress={() => start && onBook({ start, end: start + long * MIN })} />
      </View>
    </View>
  );
}

/** The hours of one day, from now on, with what is taken and what is chosen. */
function Day({ c, day, now, taken, own, pick, text, onPress, onSee }: { c: Charger; day: number; now: number; taken: Span[]; own: Booking[]; pick: Span | null; text: string; onPress: (half: number) => void; onSee: (id: string) => void }) {
  const open = hoursOn(c, new Date(day).getDay()) ?? [0, 24];
  const clock = (h: number) => new Date(day).setHours(h, 0, 0, 0);
  const halfNow = Math.floor(now / (30 * MIN)) * 30 * MIN;
  const from = Math.max(clock(open[0]), day <= now ? halfNow : 0);
  const to = clock(open[1]);
  const halves = Math.max(0, Math.round((to - from) / (30 * MIN)));
  const y = (t: number) => ((Math.min(to, Math.max(from, t)) - from) / (30 * MIN)) * HALF;
  const view = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const placed = React.useRef(false);
  // another day opens at the own booking, or in the morning
  const first = Math.max(0, y(pick?.start ?? own.find((b) => b.start >= from && b.start < to)?.start ?? clock(8)) - HALF);
  const seen = (s: Span) => s.end > from && s.start < to;
  const block = (s: Span) => ({ position: "absolute", left: GUTTER, right: pad, top: y(s.start) + 1, height: Math.max(14, y(s.end) - y(s.start) - 2), borderRadius: 10, borderCurve: "continuous", overflow: "hidden" }) as const;
  if (!halves)
    return (
      <View style={{ flex: 1, justifyContent: "center" }}>
        <T s="subhead" c={color.text2} center>
          Closed for today. Choose another day.
        </T>
      </View>
    );
  return (
    <ScrollView
      ref={view}
      indicatorStyle="white"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onContentSizeChange={() => {
        if (placed.current) return;
        placed.current = true;
        if (day > now || pick) view.current?.scrollTo({ y: first, animated: false });
      }}
      style={{ flex: 1, marginTop: space.m, borderTopWidth: 1, borderTopColor: color.line }}
      contentContainerStyle={{ paddingVertical: space.m }}
    >
      <View style={{ height: halves * HALF }}>
        {Array.from({ length: halves + 1 }, (_, i) => {
          const t = from + i * 30 * MIN;
          const whole = new Date(t).getMinutes() === 0;
          return whole ? (
            <View key={i} pointerEvents="none" style={{ position: "absolute", top: i * HALF - 8, left: 0, right: pad, height: 16, flexDirection: "row", alignItems: "center" }}>
              <T s="caption" c={color.text3} maxFontSizeMultiplier={1.1} style={{ width: GUTTER - 8, textAlign: "right", fontSize: 11 }}>
                {clockText(t)}
              </T>
              <View style={{ flex: 1, height: 1, marginLeft: 8, backgroundColor: color.fill }} />
            </View>
          ) : null;
        })}
        {Array.from({ length: halves }, (_, i) => {
          const t = from + i * 30 * MIN;
          const is = taken.some((s) => s.start < t + 30 * MIN && s.end > t);
          return <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${clockText(t)}${is ? ", taken" : ""}`} onPress={() => onPress(t)} style={{ position: "absolute", left: GUTTER, right: pad, top: i * HALF, height: HALF }} />;
        })}
        {taken.filter(seen).map((s) => (
          <View key={`t${s.start}`} pointerEvents="none" style={[block(s), { paddingHorizontal: space.m, justifyContent: "center", backgroundColor: color.well, borderLeftWidth: 3, borderLeftColor: color.ring }]}>
            <T s="caption" c={color.text3} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {s.start <= now ? `In use until ${clockText(s.end)}` : "Taken"}
            </T>
          </View>
        ))}
        {own.filter(seen).map((b) => (
          <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`Your booking at ${b.c.site}, ${clockText(b.start)} to ${clockText(b.end)}. Open`} onPress={() => onSee(b.id)} style={[block(b), { flexDirection: "row", alignItems: "center", paddingHorizontal: space.m, backgroundColor: MINE.bg, borderLeftWidth: 3, borderLeftColor: MINE.edge }]}>
            <View style={{ flex: 1 }}>
              <T s="caption" c={MINE.ink} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontFamily: "Poppins_600SemiBold" }}>
                {b.c.id === c.id ? "Your booking" : `Your booking, ${b.c.site}`}
              </T>
              {b.end - b.start > 30 * MIN ? (
                <T s="caption" c={MINE.ink} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontSize: 11 }}>
                  {clockText(b.start)} to {clockText(b.end)} · {carName(b.car)}
                </T>
              ) : null}
            </View>
            <ChevronRight size={16} color={MINE.ink} />
          </Pressable>
        ))}
        {pick ? (
          <Animated.View key="pick" pointerEvents="none" entering={FadeIn.duration(160)} layout={LinearTransition.springify().duration(320).dampingRatio(1)} style={[block(pick), { paddingHorizontal: space.m, justifyContent: "center", backgroundColor: color.green, borderWidth: 1, borderColor: color.greenText }]}>
            <T s="caption" numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontFamily: "Poppins_600SemiBold" }}>
              {clockText(pick.start)} to {clockText(pick.end)} · {text}
            </T>
          </Animated.View>
        ) : null}
      </View>
    </ScrollView>
  );
}

/** Right after booking. */
export function BookedStep({ b, moved, onDirections, onDone }: { b: Booking; moved?: boolean; onDirections: () => void; onDone: () => void }) {
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <View style={{ alignItems: "center" }}>
        <Badge icon={CalendarCheck} at={56} bg={color.green} />
        <T s="title2" center style={{ marginTop: space.m }}>
          {moved ? "Time changed" : "Charger booked"}
        </T>
        <T s="title3" center style={{ marginTop: space.l }}>
          {whenText(b.start, Date.now())} to {clockText(b.end)}
        </T>
        <T s="subhead" c={color.text2} center style={{ marginTop: space.xs }}>
          {b.c.site}, {b.c.label}
        </T>
        <T s="subhead" c={color.text2} center>
          {carName(b.car)}
        </T>
      </View>
      <Note text={`Start by ${clockText(holdEnd(b))}, or it is cancelled.`} />
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.l, marginHorizontal: space.l - pad }}>
        <Button title="Directions" icon={Navigation} quiet onPress={onDirections} style={{ flex: 1 }} />
        <Button title="Done" onPress={onDone} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/** One figure of the row under a booking, with a thin line before it. */
function Fig({ label, value, line }: { label: string; value: string; line?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label} ${value}`} style={{ flex: 1, alignItems: "center", paddingHorizontal: space.xs, borderLeftWidth: line ? 1 : 0, borderLeftColor: color.line }}>
      <T s="headline" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </T>
      <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.3}>
        {label}
      </T>
    </View>
  );
}
/** 12 min, 1 h 5 min */
const minText = (m: number) => (m < 60 ? `${Math.max(1, Math.round(m))} min` : `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${Math.round(m % 60)} min` : ""}`);
/** 1:42:10, 9:05: the time left, by the second */
function clockLeft(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? (h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : `${h}:${String(m).padStart(2, "0")}:${ss}`) : `${m}:${ss}`;
}
/** When to leave to be there 15 minutes early, from the drive time; or the same advice without it. */
function leaveText(b: Booking, drive: number | null, now: number) {
  const arrive = b.start - EARLY_MIN * MIN;
  if (drive == null) return `Reach ${EARLY_MIN} min early. You can start then if it is free.`;
  const leave = arrive - Math.ceil(drive) * MIN;
  return leave <= now ? `Leave now to be there ${EARLY_MIN} min early.` : `Leave by ${clockText(leave)} to be there ${EARLY_MIN} min early.`;
}

/** One short line with an ⓘ in front: what to know about a booking, nothing more. */
const Note = ({ text, style }: { text: string; style?: object }) => (
  <View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: space.l }, style]}>
    <Info size={15} strokeWidth={1.75} color={color.text2} />
    <T s="footnote" c={color.text2} style={{ flexShrink: 1 }}>
      {text}
    </T>
  </View>
);

/** The booking until it starts, and then the minutes the charger is held. */
export function BookingStep({ b, trip, onClose, onStart, onDirections, onMove, onCancel }: { b: Booking; /** how far the place is from the driver and the drive in minutes, when known */ trip?: { far: string; min: number | null } | null; onClose: () => void; onStart: () => void; onDirections: () => void; onMove: () => void; onCancel: () => void }) {
  const now = useNow();
  const short = useShort();
  const [sure, setSure] = React.useState(false);
  const hold = phaseOf(b, now) !== "before";
  const left = holdEnd(b) - now;
  const at = short ? 160 : 192;
  return (
    <View style={{ padding: pad, paddingBottom: space.s }}>
      <Top c={b.c}>
        <Circle icon={X} label="Close" onPress={onClose} inCard />
      </Top>
      {hold ? (
        <View accessible accessibilityLabel={`${countText(left)} left to start charging`} style={{ width: at, height: at, alignSelf: "center", alignItems: "center", justifyContent: "center", marginVertical: short ? space.m : space.l }}>
          <Progress at={at} share={Math.max(0, left) / (HOLD_MIN * MIN)} warn={left < MIN} />
          <T s="hero" maxFontSizeMultiplier={1} c={left < MIN ? color.amber : color.text} style={{ fontSize: 48, lineHeight: 56, fontVariant: ["tabular-nums"] }}>
            {countText(left)}
          </T>
          <T s="footnote" c={color.text2} maxFontSizeMultiplier={1.2}>
            to start charging
          </T>
        </View>
      ) : (
        <View accessible style={{ marginVertical: short ? space.l : space.xl }}>
          <T s="hero" center numberOfLines={1} adjustsFontSizeToFit>
            {clockText(b.start)}
          </T>
          <T s="subhead" c={color.text2} center>
            {dayName(b.start, now)}, until {clockText(b.end)}
          </T>
        </View>
      )}
      <T s="subhead" center>
        {carName(b.car)}
        {b.car.plate ? <T s="subhead" c={color.text2}>{` · ${b.car.plate}`}</T> : null}
      </T>
      {hold || sure ? null : (
        // like the figures while charging: how far, the drive, and the time left to the booking, counting down
        <View style={{ flexDirection: "row", marginTop: space.l }}>
          <Fig label="Away" value={trip?.far ?? "–"} />
          <Fig label="Drive" value={trip?.min != null ? minText(trip.min) : "–"} line />
          <Fig label="Starts in" value={clockLeft(b.start - now)} line />
        </View>
      )}
      <Note style={{ marginTop: space.m, minHeight: 24 }} text={sure ? "Cancel it? Nothing has been paid." : hold ? `Kept for you until ${clockText(holdEnd(b))}.` : leaveText(b, trip?.min ?? null, now)} />
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.l, marginHorizontal: space.l - pad }}>
        {sure ? (
          <>
            <Button title="Keep it" quiet onPress={() => setSure(false)} style={{ flex: 1 }} />
            <Button title="Cancel now" danger onPress={onCancel} style={{ flex: 1 }} />
          </>
        ) : (
          <>
            {hold ? null : <Circle icon={CalendarClock} label="Change time" onPress={onMove} inCard at={52} />}
            <Circle icon={Trash2} label="Cancel booking" onPress={() => setSure(true)} inCard at={52} />
            {canStart(b, now) ? (
              <>
                <Circle icon={Navigation} label="Directions" onPress={onDirections} inCard at={52} />
                <Button title="Start charging" icon={Zap} onPress={onStart} style={{ flex: 1 }} />
              </>
            ) : (
              <Button title="Directions" icon={Navigation} onPress={onDirections} style={{ flex: 1 }} />
            )}
          </>
        )}
      </View>
      <View style={{ height: space.s }} />
    </View>
  );
}

/** The 10 minutes went by without a charge. */
export function MissedStep({ b, onAgain, onDone }: { b: Booking; onAgain: () => void; onDone: () => void }) {
  return (
    <View accessibilityLiveRegion="assertive" style={{ padding: pad, paddingBottom: space.l }}>
      <Badge icon={CalendarX} at={56} ink={color.amber} />
      <T s="title2" style={{ marginTop: space.l }}>
        Booking cancelled
      </T>
      <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
        You had not started charging at {b.c.site} by {clockText(holdEnd(b))}, so the charger is free for others again. You have not paid anything.
      </T>
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.xl, marginHorizontal: space.l - pad }}>
        <Button title="Close" quiet onPress={onDone} style={{ flex: 1 }} />
        <Button title="Book again" onPress={onAgain} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/** The next booking, over the map, so it is never forgotten. While the charger is held it counts down. */
export function BookingPill({ b, onPress }: { b: Booking; onPress: () => void }) {
  const now = useNow();
  const hold = phaseOf(b, now) !== "before";
  const left = countText(holdEnd(b) - now);
  return (
    <Press label={hold ? `Your booking at ${b.c.site}: ${left} left to start charging` : `Your booking at ${b.c.site}, ${whenText(b.start, now)}`} onPress={onPress}>
      <Glass radius={size.tap / 2} interactive style={{ height: size.tap, flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: space.l }}>
        <View>
          <CalendarCheck size={18} color={hold ? color.amber : color.greenText} />
        </View>
        <T s="footnote" numberOfLines={1} maxFontSizeMultiplier={1.2} c={hold ? color.amber : color.text} style={{ fontFamily: "Poppins_600SemiBold", fontVariant: ["tabular-nums"] }}>
          {hold ? `${left} left` : whenText(b.start, now)}
        </T>
        <T s="footnote" c={color.text2} numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ flexShrink: 1 }}>
          {b.c.site}
        </T>
      </Glass>
    </Press>
  );
}
