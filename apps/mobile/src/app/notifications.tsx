import * as React from "react";
import { Bell, CalendarClock, MessageCircle, PlugZap, Wallet, type LucideIcon } from "lucide-react-native";
import { LIVE } from "@/data/live/on";
import { Platform } from "react-native";
import { pushAllowed } from "@/data/live/push";
import { NOTICES, type Notice } from "@/data/notices";
import { useStore } from "@/data/store";
import { Button } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { Group, Page, Row } from "@/ui/page";
import { useSave } from "@/ui/save";

const ICON: Record<Notice, LucideIcon> = { charge: PlugZap, booking: CalendarClock, free: Bell, money: Wallet, report: MessageCircle };

/** What the driver is told about while the app is closed. */
function Notifications() {
  const s = useStore();
  const [on, setOn] = React.useState(false);
  React.useEffect(() => {
    if (LIVE) void pushAllowed().then(setOn, () => null);
  }, []);
  const where = Platform.OS === "web" ? "in this browser" : "on this phone";
  const [busy, save] = useSave();
  return (
    <Page title="Notifications">
      {LIVE ? <Button title={on ? `On ${where}` : busy ? "Turning on" : `Turn on ${where}`} disabled={on || busy} onPress={() => void save(s.allowNotices, () => setOn(true))} /> : null}
      <Group note="We send no advertising. Receipts come by email as well.">
        {NOTICES.map((n) => (
          <Row key={n.key} icon={ICON[n.key]} title={n.title} sub={n.sub} {...(LIVE ? null : { toggle: s.notices[n.key], onToggle: (to: boolean) => s.setNotices((x) => ({ ...x, [n.key]: to })) })} />
        ))}
      </Group>
    </Page>
  );
}

export default gated(Notifications);
