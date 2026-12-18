import * as React from "react";
import { Bell, CalendarClock, MessageCircle, PlugZap, Wallet, type LucideIcon } from "lucide-react-native";
import { LIVE } from "@/data/live/on";
import { canPush } from "@/data/live/push";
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
  const [on, setOn] = React.useState(() => LIVE && canPush() && Notification.permission === "granted");
  const [busy, save] = useSave();
  return (
    <Page title="Notifications">
      {LIVE ? <Button title={on ? "On in this browser" : busy ? "Turning on" : "Turn on in this browser"} disabled={on || busy} onPress={() => void save(s.allowNotices, () => setOn(true))} /> : null}
      <Group note="We send no advertising. Receipts come by email as well.">
        {NOTICES.map((n) => (
          <Row key={n.key} icon={ICON[n.key]} title={n.title} sub={n.sub} {...(LIVE ? null : { toggle: s.notices[n.key], onToggle: (to: boolean) => s.setNotices((x) => ({ ...x, [n.key]: to })) })} />
        ))}
      </Group>
    </Page>
  );
}

export default gated(Notifications);
