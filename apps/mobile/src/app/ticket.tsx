import * as React from "react";
import { View, type ScrollView } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CircleAlert, MessageSquarePlus, ReceiptText } from "lucide-react-native";
import { PROBLEM_NAME, type Pick } from "@/data/help";
import { timeText, useStore } from "@/data/store";
import { Bubble, ChatFrame, Composer, RateChat } from "@/screens/chat";
import { goBack } from "@/ui/back";
import { Button } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Empty, Page, Row } from "@/ui/page";
import { say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";

/** One support chat, like WhatsApp: the ticket number on top, the messages, writing with photos, and ending it with a rating. */
function Ticket() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useStore();
  const r = s.reports.find((x) => x.id === id);
  const charge = s.charges.find((c) => c.id === r?.charge);
  const [busy, setBusy] = React.useState(false);
  const [skipped, setSkipped] = React.useState(false);
  const scroller = React.useRef<React.ComponentRef<typeof ScrollView>>(null);

  const read = React.useEffectEvent(() => {
    if (r && !r.seen) s.readReport(r.id);
  });
  React.useEffect(() => read(), [r?.seen]);

  if (!r)
    return (
      <Page title="Support">
        <Empty icon={CircleAlert} title="Chat not found" text="Open it again from Support." />
      </Page>
    );
  const open = r.state !== "closed";
  const firstAt = r.messages[0]?.at ?? r.at;
  const send = async (text: string, files: Pick[]) => {
    setBusy(true);
    const wrong = await s.writeReport(r.id, text, files);
    setBusy(false);
    if (wrong) {
      say("Your message was not sent", wrong);
      return false;
    }
    haptic.good();
    return true;
  };
  const end = () =>
    sure("End this chat?", "End it when your problem is solved. You can start a new chat at any time.", "End chat", () =>
      void (async () => {
        const wrong = await s.closeReport(r.id);
        if (wrong) return say("The chat was not ended", wrong);
        haptic.good();
      })(),
    );
  const rate = async (stars: number, text: string) => {
    setBusy(true);
    const wrong = await s.rateReport(r.id, stars, text);
    setBusy(false);
    if (wrong) return say("Your rating was not sent", wrong);
    haptic.good();
  };
  const bottom = open ? (
    <Composer busy={busy} onSend={send} />
  ) : !r.rating && !skipped ? (
    <RateChat busy={busy} onSubmit={(n, t) => void rate(n, t)} onSkip={() => setSkipped(true)} />
  ) : (
    <Button title="Start a new chat" icon={MessageSquarePlus} onPress={() => router.replace("/report")} />
  );
  return (
    <ChatFrame title={`Ticket #${r.no}`} sub={`WayTara Support · ${PROBLEM_NAME[r.problem]}`} onClose={open ? end : () => goBack(router, "/help")} closeLabel={open ? "End chat" : "Close"} scroller={scroller} bottom={bottom}>
      <T s="caption" c={color.text3} center>
        {timeText(r.at)}
      </T>
      {charge ? (
        <View style={{ borderRadius: radius.inner, overflow: "hidden", backgroundColor: color.solid, borderWidth: 0.5, borderColor: color.line }}>
          <Row icon={ReceiptText} title={charge.c.site} sub={`About this charge · ${timeText(charge.end)}`} onPress={() => router.push(`/receipt/${charge.id}`)} />
        </View>
      ) : null}
      {r.messages.slice(0, 1).map((m, i) => (
        <Bubble key={`f${i}`} me={m.me} text={m.text} at={m.at} files={m.files} />
      ))}
      {/* the first answer comes at once, so the driver knows the ticket is open */}
      <Bubble me={false} text={`Thank you. Your ticket #${r.no} is open. Our support team looks into it and replies right here. You will get a notification.`} at={firstAt} />
      {r.messages.slice(1).map((m, i) => (
        <Bubble key={i} me={m.me} text={m.text} at={m.at} files={m.files} />
      ))}
      {!open ? (
        <View style={{ alignSelf: "center", paddingHorizontal: space.l, paddingVertical: space.s, marginTop: space.s, borderRadius: pad, backgroundColor: color.fill }}>
          <T s="footnote" c={color.text2} center>
            {r.rating ? `Chat ended · You rated it ${r.rating} of 5. Thank you!` : "Chat ended"}
          </T>
        </View>
      ) : null}
    </ChatFrame>
  );
}

export default gated(Ticket);
