import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CalendarClock, Car, Hash, Info, MapPin, Plug, ReceiptText } from "lucide-react-native";
import { canStart, clockText, countText, holdEnd, MIN } from "@/data/booking";
import { placeText } from "@/data/chargers";
import { kwhText, rupees } from "@/data/money";
import { useStore } from "@/data/store";
import { carName } from "@/data/vehicles";
import { chargerLine, DateTile, endedText, lengthText, longDay, Pill, spanText, stampText, statusOf } from "@/screens/booking-parts";
import { Button } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { useNow } from "@/ui/now";
import { Empty, Group, Page, Row } from "@/ui/page";
import { done, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** One booking in full: when, where, which charger and plug, which car, when it was booked, how it ended and the charge it led to. */
function BookingPage() {
  const router = useRouter();
  const s = useStore();
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useNow(1000);
  const b = s.bookings.find((x) => x.id === id);
  if (!b) return <Page title="Booking">{<Empty icon={CalendarClock} title="Booking not found" text="It may have been removed. Go back to your bookings." />}</Page>;

  const st = statusOf(b, now);
  const coming = b.state === "booked";
  const held = coming && canStart(b, now);
  const charge = b.charge ? s.charges.find((c) => c.id === b.charge) : undefined;
  const ended = endedText(b);
  const startsIn = b.start - now;
  const go = () => {
    s.setAsk({ booking: b.id });
    router.dismissTo("/");
  };
  const cancel = () =>
    sure("Cancel this booking?", `${b.c.site}, ${longDay(b.start)}, ${spanText(b)}. The time is freed for others.`, "Cancel booking", () => {
      void done(s.cancelBooking(b.id), "The booking was not cancelled").then((ok) => ok && router.back());
    });

  return (
    <Page
      title="Booking"
      foot={
        coming ? (
          <View style={{ gap: space.s }}>
            <Button title={held ? "Go to the charger" : "See the charger"} onPress={go} />
            <Button title="Cancel booking" quiet onPress={cancel} />
          </View>
        ) : undefined
      }
    >
      {/* the date, the time and where it stands */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.l, paddingHorizontal: space.xs }}>
        <DateTile t={b.start} on={held} />
        <View style={{ flex: 1, gap: 2 }}>
          <T s="title3">{spanText(b)}</T>
          <T s="subhead" c={color.text2}>
            {`${longDay(b.start)} · ${lengthText(b)}`}
          </T>
        </View>
        <Pill s={st} />
      </View>
      {coming ? (
        <T s="footnote" c={held ? color.greenText : color.text3} style={{ marginTop: space.m, marginHorizontal: space.xs }}>
          {held
            ? now < b.start
              ? `You can start now. Your time begins at ${clockText(b.start)}.`
              : `Held for you until ${clockText(holdEnd(b))} · ${countText(holdEnd(b) - now)} left`
            : `Starts in ${startsIn < 60 * MIN ? `${Math.ceil(startsIn / MIN)} min` : startsIn < 24 * 60 * MIN ? `${Math.floor(startsIn / (60 * MIN))} h ${Math.round((startsIn % (60 * MIN)) / MIN)} min` : `${Math.round(startsIn / (24 * 60 * MIN))} days`}. Start within 10 minutes of the time, or it is cancelled.`}
        </T>
      ) : null}

      <View style={{ gap: space.xl, marginTop: space.xl }}>
        <Group title="Where">
          <Row icon={MapPin} title={b.c.site} sub={placeText(b.c) || undefined} />
          <Row icon={Plug} title={chargerLine(b) || b.c.label} sub={b.plug ? `Plug ${b.plug}${b.c.current ? ` · ${b.c.current}` : ""}` : b.c.current || undefined} />
        </Group>

        <Group title="Car">
          <Row icon={Car} title={carName(b.car) || "Your car"} sub={b.car.plate || undefined} />
        </Group>

        <Group title="Booking">
          {b.bookedAt ? <Row icon={CalendarClock} title="Booked on" value={stampText(b.bookedAt)} /> : null}
          <Row icon={Hash} title="Booking number" value={`#${b.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`} />
          {ended ? <Row icon={Info} title={ended} /> : null}
        </Group>

        {b.state === "used" && b.charge ? (
          <Group title="Charge">
            <Row icon={ReceiptText} title={b.kwh != null ? kwhText(b.kwh) : "Your charge"} sub="See the receipt" value={charge ? (charge.by === "free" ? "Free" : rupees(charge.cost)) : undefined} valueTint={color.text} onPress={() => router.push(`/receipt/${b.charge}`)} />
          </Group>
        ) : null}
      </View>
    </Page>
  );
}

export default gated(BookingPage);
