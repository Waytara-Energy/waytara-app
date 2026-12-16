import * as React from "react";
import { ScrollView, View } from "react-native";
import { CalendarCheck, CalendarX, Navigation, X, Zap } from "lucide-react-native";
import { canStart, clockText, countText, dayName, daysFrom, EARLY_MIN, HOLD_MIN, holdEnd, LENGTHS, MIN, phaseOf, startsOf, whenText, type Booking, type Span } from "@/data/booking";
import type { Charger } from "@/data/chargers";
import { minutesText, rupees } from "@/data/money";
import { carName, type Vehicle } from "@/data/vehicles";
import { Button, Circle, Link, Press } from "@/ui/buttons";
import { Glass } from "@/ui/glass";
import { haptic } from "@/ui/haptics";
import { useShort } from "@/ui/keypad";
import { useNow } from "@/ui/now";
import { Badge, CarLine, Chip } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, size, space } from "@/ui/tokens";
import { Top } from "./amount";
import { Progress } from "./charging";

const WEEKDAY = new Intl.DateTimeFormat("en-IN", { weekday: "short" });
const held = `Start charging within ${HOLD_MIN} minutes of your time. After that the booking is cancelled.`;

/** Choosing a day, how long, and a start; with `move` another time for that booking. One booking for each vehicle, so nobody holds several chargers. */
export function BookStep({ c, car, move, taken, has, onCar, onClose, onSee, onBook }: { c: Charger; car: Vehicle | null; move?: Booking; taken: Span[]; has?: Booking; onCar: () => void; onClose: () => void; onSee: () => void; onBook: (s: Span) => void }) {
  const now = useNow(30_000);
  const days = daysFrom(now);
  const [day, setDay] = React.useState(() => Math.max(0, days.findLastIndex((d) => !!move && d <= move.start)));
  const [long, setLong] = React.useState(() => (move ? (move.end - move.start) / MIN : 60));
  const [at, setAt] = React.useState<number | null>(move?.start ?? null);
  const starts = startsOf(c, days[day], long, taken, now);
  const start = starts.find((x) => x.at === at && x.free)?.at;
  const same = !!move && start === move.start && long * MIN === move.end - move.start;
  const kwh = Math.round(((c.kw * long) / 60) * 10) / 10;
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
      <ScrollView indicatorStyle="white" style={{ flex: 1, marginTop: space.s }} contentContainerStyle={{ paddingBottom: space.l }}>
        <Label text="Day" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s, paddingHorizontal: pad }}>
          {days.map((d, i) => {
            const on = i === day;
            return (
              <Press
                key={d}
                label={dayName(d, now)}
                selected={on}
                buzz={false}
                onPress={() => {
                  haptic.pick();
                  setDay(i);
                  setAt(null);
                }}
              >
                <View style={{ minWidth: 56, height: 64, paddingHorizontal: space.s, borderRadius: radius.inner, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: on ? color.text : color.fill }}>
                  <T s="caption" c={on ? "#000000" : color.text2} maxFontSizeMultiplier={1.2}>
                    {i === 0 ? "Today" : WEEKDAY.format(d)}
                  </T>
                  <T s="title3" c={on ? "#000000" : color.text} maxFontSizeMultiplier={1.2}>
                    {new Date(d).getDate()}
                  </T>
                </View>
              </Press>
            );
          })}
        </ScrollView>
        <Label text="How long" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s, paddingHorizontal: pad }}>
          {LENGTHS.map((m) => (
            <Chip key={m} title={minutesText(m)} on={m === long} onPress={() => setLong(m)} />
          ))}
        </ScrollView>
        <Label text="Start" />
        {starts.some((x) => x.free) ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s, paddingHorizontal: pad }}>
            {starts.map((x) => {
              const on = x.at === start;
              return (
                <Press
                  key={x.at}
                  label={x.free ? clockText(x.at) : `${clockText(x.at)}, taken`}
                  selected={on}
                  disabled={!x.free}
                  buzz={false}
                  onPress={() => {
                    haptic.pick();
                    setAt(x.at);
                  }}
                  style={{ width: "22.8%" }}
                >
                  <View style={{ height: size.tap, borderRadius: 14, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: on ? color.text : x.free ? color.fill : "transparent" }}>
                    <T s="footnote" c={on ? "#000000" : x.free ? color.text : color.text3} numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontFamily: "Poppins_500Medium", textDecorationLine: x.free ? "none" : "line-through" }}>
                      {clockText(x.at)}
                    </T>
                  </View>
                </Press>
              );
            })}
          </View>
        ) : (
          <T s="subhead" c={color.text2} style={{ paddingHorizontal: pad }}>
            No free time for {minutesText(long)} on this day. Choose a shorter time or another day.
          </T>
        )}
      </ScrollView>
      <View style={{ padding: space.l, paddingTop: space.m, borderTopWidth: 1, borderTopColor: color.line, gap: space.m }}>
        {has ? (
          <T s="footnote" c={color.amber} center>
            This vehicle already has a booking: {has.c.site}, {whenText(has.start, now).replace(/^To/, "to")}. Cancel it to book another.
          </T>
        ) : (
          <T s="footnote" c={color.text2} center>
            Booking is free. You pay when you charge, up to {kwh} kWh at {rupees(c.price)}/kWh. {HOLD_MIN} minutes late and the booking is cancelled.
          </T>
        )}
        {has ? <Button title="See that booking" quiet onPress={onSee} /> : <Button title={same ? "Choose another time" : start ? `${move ? "Change to" : "Book for"} ${whenText(start, now).replace(/^To/, "to")}` : "Choose a start time"} disabled={!start || same} onPress={() => start && onBook({ start, end: start + long * MIN })} />}
      </View>
    </View>
  );
}

const Label = ({ text }: { text: string }) => (
  <T s="footnote" c={color.text2} accessibilityRole="header" style={{ marginHorizontal: pad, marginTop: space.l, marginBottom: space.s }}>
    {text}
  </T>
);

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
      <Note text={`Plug in and start by ${clockText(holdEnd(b))}. After that the booking is cancelled and others can use the charger.`} />
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.l, marginHorizontal: space.l - pad }}>
        <Button title="Directions" icon={Navigation} quiet onPress={onDirections} style={{ flex: 1 }} />
        <Button title="Done" onPress={onDone} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const Note = ({ text }: { text: string }) => (
  <View style={{ marginTop: space.l, padding: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(255,255,255,0.06)" }}>
    <T s="footnote" c={color.text2} center>
      {text}
    </T>
  </View>
);

/** The booking until it starts, and then the minutes the charger is held. */
export function BookingStep({ b, onClose, onStart, onDirections, onMove, onCancel }: { b: Booking; onClose: () => void; onStart: () => void; onDirections: () => void; onMove: () => void; onCancel: () => void }) {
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
            {dayName(b.start, now)}, until {clockText(b.end)} · {inText(b.start - now)}
          </T>
        </View>
      )}
      <T s="subhead" center>
        {carName(b.car)}
      </T>
      <T s="footnote" c={color.text2} center style={{ marginTop: space.s, minHeight: 36 }}>
        {sure ? "The charger is free for others again. You have not paid anything." : hold ? `The charger is kept for you until ${clockText(holdEnd(b))}. Then the booking is cancelled.` : `${held} You can start up to ${EARLY_MIN} minutes early if the charger is free.`}
      </T>
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.l, marginHorizontal: space.l - pad }}>
        {sure ? (
          <>
            <Button title="Keep it" quiet onPress={() => setSure(false)} style={{ flex: 1 }} />
            <Button title="Cancel now" danger onPress={onCancel} style={{ flex: 1 }} />
          </>
        ) : canStart(b, now) ? (
          <>
            <Circle icon={Navigation} label="Directions" onPress={onDirections} inCard at={52} />
            <Button title="Start charging" icon={Zap} onPress={onStart} style={{ flex: 1 }} />
          </>
        ) : (
          <Button title="Directions" icon={Navigation} onPress={onDirections} style={{ flex: 1 }} />
        )}
      </View>
      {sure ? (
        <View style={{ height: space.s }} />
      ) : (
        <View style={{ flexDirection: "row", justifyContent: "center", gap: space.l }}>
          {hold ? null : <Link title="Change time" onPress={onMove} />}
          <Link title="Cancel booking" onPress={() => setSure(true)} />
        </View>
      )}
    </View>
  );
}

function inText(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / MIN));
  const days = Math.floor(min / 1440);
  return days ? `in ${days} ${days === 1 ? "day" : "days"}` : `in ${minutesText(min)}`;
}

/** The 5 minutes went by without a charge. */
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
