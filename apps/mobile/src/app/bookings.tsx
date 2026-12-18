import { useRouter } from "expo-router";
import { CalendarCheck, CalendarX, Zap } from "lucide-react-native";
import { clockText, HOLD_MIN, upcoming, whenText, type Booking } from "@/data/booking";
import { useStore } from "@/data/store";
import { carName } from "@/data/vehicles";
import { gated } from "@/ui/gate";
import { Empty, Group, Page, Row } from "@/ui/page";
import { color } from "@/ui/tokens";

const ENDED: Record<Exclude<Booking["state"], "booked">, string> = { used: "Charged", cancelled: "You cancelled", missed: "Cancelled, not there in time" };

function Bookings() {
  const router = useRouter();
  const s = useStore();
  const now = Date.now();
  const next = upcoming(s.bookings);
  const past = s.bookings.filter((b) => b.state !== "booked").sort((a, b) => b.start - a.start);
  return (
    <Page title="Bookings">
      {next.length ? (
        <Group title="Coming up" note={`Start charging within ${HOLD_MIN} minutes of your time. After that the booking is cancelled.`}>
          {next.map((b) => (
            <Row
              key={b.id}
              icon={CalendarCheck}
              title={`${whenText(b.start, now)} to ${clockText(b.end)}`}
              sub={`${b.c.site} · ${carName(b.car)}`}
              onPress={() => {
                s.setAsk({ booking: b.id });
                router.dismissTo("/");
              }}
            />
          ))}
        </Group>
      ) : (
        <Empty icon={CalendarCheck} title="No booking coming up" text="Choose a charger on the map and press the calendar to book a time." />
      )}
      {past.length ? (
        <Group title="Earlier">
          {past.map((b) => (
            <Row key={b.id} icon={b.state === "used" ? Zap : CalendarX} tint={b.state === "used" ? undefined : color.text2} title={b.c.site} sub={`${whenText(b.start, now)} · ${ENDED[b.state as keyof typeof ENDED]}`} />
          ))}
        </Group>
      ) : null}
    </Page>
  );
}

export default gated(Bookings);
