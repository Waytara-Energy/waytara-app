import { useRouter } from "expo-router";
import { CalendarClock, CalendarX2 } from "lucide-react-native";
import { can, chargersOf, type MBooking } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { when } from "@/ui/manage-parts";
import { Empty, Group, Page, Row } from "@/ui/page";
import { sure } from "@/ui/say";
import { color } from "@/ui/tokens";

const STATE: Record<MBooking["state"], string> = { coming: "Coming", started: "Charging", missed: "Missed", cancelled: "Cancelled" };

/** Bookings on the chargers this person may see, and which chargers take bookings. */
export default function Bookings() {
  const router = useRouter();
  const m = useManage();
  const { site, seat } = m;
  const mine = chargersOf(site, seat);
  const ids = mine.map((c) => c.id);
  const list = site.bookings.filter((b) => ids.includes(b.charger)).sort((a, b) => a.at - b.at);
  const coming = list.filter((b) => b.state === "coming");
  const done = list.filter((b) => b.state !== "coming");
  const name = (id: string) => site.chargers.find((c) => c.id === id)?.name ?? "";
  const operate = can(seat, "operate");
  const row = (b: MBooking) => (
    <Row
      key={b.id}
      icon={b.state === "coming" ? CalendarClock : CalendarX2}
      tint={b.state === "missed" || b.state === "cancelled" ? color.text3 : undefined}
      title={`${when(b.at)} · ${b.minutes} min`}
      sub={`${name(b.charger)} · ${b.who} · ${b.car}`}
      value={STATE[b.state]}
      valueTint={b.state === "started" ? color.me : undefined}
      onPress={b.state === "coming" && operate ? () => sure("Cancel this booking?", `${b.who} is told at once. Booking is free, so nothing is refunded.`, "Cancel booking", () => m.setBooking(b.id, "cancelled")) : undefined}
    />
  );
  return (
    <Page back="/manage" title="Bookings">
      {coming.length ? <Group title="Coming" note="A booking is cancelled by itself when the car does not start within 10 minutes.">{coming.map(row)}</Group> : <Empty icon={CalendarClock} title="No bookings coming" text="Drivers can book the chargers that take bookings, up to 7 days ahead." />}
      {done.length ? <Group title="Earlier today">{done.map(row)}</Group> : null}
      <Group title="Take bookings" note={can(seat, "price") ? "Turn booking on or off on each charger's page." : undefined}>
        {mine.map((c) => (
          <Row key={c.id} title={c.name} value={c.booking ? "On" : "Off"} valueTint={c.booking ? color.greenText : undefined} onPress={() => router.push(`/manage/charger/${c.id}`)} />
        ))}
      </Group>
    </Page>
  );
}
