import * as React from "react";
import { ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { CalendarCheck, CalendarX } from "lucide-react-native";
import { canStart, clockText, countText, HOLD_MIN, holdEnd, upcoming, type Booking } from "@/data/booking";
import { useStore } from "@/data/store";
import { carLine, chargerLine, DateTile, lengthText, Pill, spanText, statusOf } from "@/screens/booking-parts";
import { Button, Press } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { useNow } from "@/ui/now";
import { Empty, Page } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

type Tab = "upcoming" | "past";
type Kind = "all" | "used" | "cancelled" | "missed";
const KINDS: { k: Kind; title: string }[] = [
  { k: "all", title: "All" },
  { k: "used", title: "Charged" },
  { k: "cancelled", title: "Cancelled" },
  { k: "missed", title: "Missed" },
];
const MONTH = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });

/** The driver's bookings: the one held now on top, then the ones to come, and the past ones by month with a filter. A press opens one. */
function Bookings() {
  const router = useRouter();
  const s = useStore();
  const now = useNow(15_000);
  const next = upcoming(s.bookings);
  const past = s.bookings.filter((b) => b.state !== "booked").sort((a, b) => b.start - a.start);
  const [tab, setTab] = React.useState<Tab>(next.length || !past.length ? "upcoming" : "past");
  const [kind, setKind] = React.useState<Kind>("all");
  const held = next.find((b) => canStart(b, now));
  const rest = next.filter((b) => b !== held);
  const shown = past.filter((b) => kind === "all" || b.state === kind);
  const months: [string, Booking[]][] = [];
  for (const b of shown) {
    const m = MONTH.format(b.start);
    const at = months.find((x) => x[0] === m);
    if (at) at[1].push(b);
    else months.push([m, [b]]);
  }
  const open = (b: Booking) => router.push(`/booking/${b.id}`);
  const go = (b: Booking) => {
    s.setAsk({ booking: b.id });
    router.dismissTo("/");
  };

  return (
    <Page title="Bookings">
      {/* Upcoming | Past */}
      <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: space.s }}>
        <Chip title={next.length ? `Upcoming · ${next.length}` : "Upcoming"} on={tab === "upcoming"} onPress={() => setTab("upcoming")} />
        <Chip title="Past" on={tab === "past"} onPress={() => setTab("past")} />
      </View>

      {tab === "upcoming" ? (
        <View style={{ gap: space.l, marginTop: space.l }}>
          {held ? <Held b={held} now={now} onGo={() => go(held)} onOpen={() => open(held)} /> : null}
          {rest.length ? (
            <View style={{ gap: space.s }}>
              {rest.map((b) => (
                <Card key={b.id} b={b} now={now} onPress={() => open(b)} />
              ))}
            </View>
          ) : null}
          {next.length ? (
            <T s="footnote" c={color.text3} style={{ marginHorizontal: space.l }}>
              {`Start charging within ${HOLD_MIN} minutes of your time, or the booking is cancelled.`}
            </T>
          ) : (
            <Empty icon={CalendarCheck} title="No bookings coming up" text="Choose a charger on the map and press the calendar to book a time." />
          )}
        </View>
      ) : (
        <View style={{ marginTop: space.m }}>
          {past.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -pad }} contentContainerStyle={{ gap: space.s, paddingHorizontal: pad }}>
              {KINDS.filter((x) => x.k === "all" || past.some((b) => b.state === x.k)).map((x) => (
                <FilterChip key={x.k} title={x.title} on={kind === x.k} onPress={() => setKind(x.k)} />
              ))}
            </ScrollView>
          ) : null}
          {months.length ? (
            months.map(([m, list]) => (
              <View key={m} style={{ marginTop: space.xl, gap: space.s }}>
                <T s="footnote" c={color.text2} accessibilityRole="header" style={{ marginLeft: space.l }}>
                  {m}
                </T>
                {list.map((b) => (
                  <Card key={b.id} b={b} now={now} onPress={() => open(b)} />
                ))}
              </View>
            ))
          ) : (
            <Empty icon={CalendarX} title={past.length ? "Nothing here" : "No past bookings"} text={past.length ? "No bookings of this kind yet." : "Your bookings show here after their time."} />
          )}
        </View>
      )}
    </Page>
  );
}

/** One booking: the date leaf, the time and its length, where, which charger and car, and its state. */
function Card({ b, now, onPress }: { b: Booking; now: number; onPress: () => void }) {
  const st = statusOf(b, now);
  const done = b.state !== "booked";
  return (
    <Press label={`${b.c.site}, ${spanText(b)}, ${st.word}`} onPress={onPress}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, padding: space.m, paddingRight: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <DateTile t={b.start} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.s }}>
            <T s="headline" c={done ? color.text2 : color.text} style={{ flexShrink: 1 }} numberOfLines={1}>
              {spanText(b)}
            </T>
            <T s="footnote" c={color.text3}>
              {lengthText(b)}
            </T>
          </View>
          <T s="subhead" c={done ? color.text2 : color.text} numberOfLines={1}>
            {b.c.site}
          </T>
          <T s="footnote" c={color.text3} numberOfLines={1}>
            {[chargerLine(b), carLine(b)].filter(Boolean).join(" · ")}
          </T>
        </View>
        <Pill s={st} />
      </View>
    </Press>
  );
}

/** The booking whose time is now: held for the driver, counting down, with a button to the charger. */
function Held({ b, now, onGo, onOpen }: { b: Booking; now: number; onGo: () => void; onOpen: () => void }) {
  const left = holdEnd(b) - now;
  const early = now < b.start;
  return (
    <View style={{ gap: space.m, padding: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1.5, borderColor: color.greenText }}>
      <Press label={`${b.c.site}, held for you`} onPress={onOpen}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
          <DateTile t={b.start} on />
          <View style={{ flex: 1, gap: 2 }}>
            <T s="footnote" c={color.greenText} style={{ fontFamily: "Poppins_600SemiBold" }}>
              {early ? `Starts at ${clockText(b.start)}. You can start now` : `Held for you · ${countText(left)} left`}
            </T>
            <T s="headline" numberOfLines={1}>
              {b.c.site}
            </T>
            <T s="footnote" c={color.text3} numberOfLines={1}>
              {[chargerLine(b), carLine(b)].filter(Boolean).join(" · ")}
            </T>
          </View>
        </View>
      </Press>
      <Button title="Go to the charger" onPress={onGo} />
    </View>
  );
}

/** A smaller chip for the kinds of past bookings. */
function FilterChip({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  return (
    <Press label={title} selected={on} onPress={onPress} buzz={false}>
      <View style={{ height: 34, paddingHorizontal: space.m + 2, borderRadius: 17, justifyContent: "center", backgroundColor: on ? color.greenFill : "transparent", borderWidth: 1, borderColor: on ? color.greenText : color.line }}>
        <T s="footnote" c={on ? color.greenText : color.text2} style={{ fontFamily: "Poppins_500Medium" }}>
          {title}
        </T>
      </View>
    </Press>
  );
}

export default gated(Bookings);
