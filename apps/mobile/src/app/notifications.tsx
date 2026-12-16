import { Bell, CalendarClock, MessageCircle, PlugZap, Wallet, type LucideIcon } from "lucide-react-native";
import { NOTICES, type Notice } from "@/data/notices";
import { useStore } from "@/data/store";
import { Group, Page, Row } from "@/ui/page";

const ICON: Record<Notice, LucideIcon> = { charge: PlugZap, booking: CalendarClock, free: Bell, money: Wallet, report: MessageCircle };

/** What the driver is told about while the app is closed. */
export default function Notifications() {
  const s = useStore();
  return (
    <Page title="Notifications">
      <Group note="We send no advertising. Receipts come by email as well.">
        {NOTICES.map((n) => (
          <Row key={n.key} icon={ICON[n.key]} title={n.title} sub={n.sub} toggle={s.notices[n.key]} onToggle={(on) => s.setNotices((x) => ({ ...x, [n.key]: on }))} />
        ))}
      </Group>
    </Page>
  );
}
