import { useRouter } from "expo-router";
import { BellRing, CarFront, CalendarClock, CalendarX, CircleAlert, CreditCard, Landmark, LocateFixed, LocateOff, MapPinOff, PlugZap, Smartphone, SmartphoneNfc, Unplug, WifiOff, ZapOff } from "lucide-react-native";
import { useStore, type Step } from "@/data/store";
import { Empty, Group, Page, Row } from "@/ui/page";

/** Development only: opens the states that are hard to reach while testing. */
export default function Preview() {
  const router = useRouter();
  const s = useStore();
  if (!__DEV__)
    return (
      <Page title="Design preview">
        <Empty icon={CircleAlert} title="Not here" text="This page is only for testing." />
      </Page>
    );
  const home = (run: () => void) => () => {
    run();
    router.dismissTo("/");
  };
  const show = (step: Step) => home(() => s.setAsk({ step }));
  const auto = (how: "due" | "paid" | "refused") => () => {
    s.tryAuto(how);
    router.push("/wallet");
  };
  return (
    <Page title="Design preview">
      <Group title="Tap to charge">
        <Row icon={SmartphoneNfc} title="Hold the phone to a charger" sub="WayTara Office, paid from the wallet" onPress={() => router.push("/c/office?via=tap")} />
        <Row icon={SmartphoneNfc} title="Hold it to a charger with free kWh" sub="Green Park Residency" onPress={() => router.push("/c/home?via=tap")} />
      </Group>
      <Group title="Charging">
        <Row icon={CircleAlert} title="The next charge does not start" sub="Pay, then see what happens" toggle={s.startFails} onToggle={s.setStartFails} />
        <Row icon={ZapOff} title="The power goes off" sub="Charging stops early" onPress={home(() => s.tryBreak("power"))} />
        <Row icon={PlugZap} title="The charger has a fault" sub="Charging stops early" onPress={home(() => s.tryBreak("fault"))} />
        <Row icon={Unplug} title="Someone takes the plug out" sub="Charging stops early" onPress={home(() => s.tryBreak("unplugged"))} />
        <Row icon={WifiOff} title="The charger loses its connection" sub="Back after 10 seconds" onPress={home(() => s.tryBreak("lost"))} />
      </Group>
      <Group title="Booking">
        <Row icon={CalendarClock} title="It is time now" sub="The 10 minutes start" onPress={home(() => s.tryBooking(10 * 60_000))} />
        <Row icon={CalendarX} title="10 seconds left" sub="Then it is cancelled" onPress={home(() => s.tryBooking(10_000))} />
      </Group>
      <Group title="Money">
        <Row icon={CreditCard} title="The next payment fails" toggle={s.payFails} onToggle={s.setPayFails} />
        <Row icon={Landmark} title="AutoPay: an amount is due" onPress={auto("due")} />
        <Row icon={Landmark} title="AutoPay: your bank paid" onPress={auto("paid")} />
        <Row icon={Landmark} title="AutoPay: your bank did not pay" onPress={auto("refused")} />
      </Group>
      <Group title="Phone">
        <Row icon={Smartphone} title="Lock screen" sub="The running charge and the notifications" onPress={() => router.push("/lock")} />
        <Row icon={LocateFixed} title="Before the phone asks for location" onPress={show("asklocation")} />
        <Row icon={CarFront} title="Finding the nearest charger (the drive)" onPress={show("finding")} />
        <Row icon={BellRing} title="Before the phone asks to notify" onPress={show("asknotify")} />
        <Row icon={LocateOff} title="Location is off" onPress={show("nolocation")} />
        <Row icon={WifiOff} title="No internet" onPress={show("nointernet")} />
        <Row icon={MapPinOff} title="No chargers near you" onPress={show("empty")} />
      </Group>
    </Page>
  );
}
