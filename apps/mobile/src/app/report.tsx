import * as React from "react";
import type { ScrollView } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CircleOff, CreditCard, PlugZap, RotateCcw, ShieldAlert, Unplug, Zap, MessageCircleQuestion } from "lucide-react-native";
import { PROBLEMS, PROBLEM_NAME, type Pick, type Problem } from "@/data/help";
import { kwhText } from "@/data/money";
import { timeText, useStore } from "@/data/store";
import { Bubble, ChatFrame, Composer, Replies } from "@/screens/chat";
import { goBack } from "@/ui/back";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { say } from "@/ui/say";

const ICON = { start: PlugZap, stop: Unplug, broken: ShieldAlert, amount: CreditCard, refund: RotateCcw, other: MessageCircleQuestion } as const;
const NONE = "none";

/** A new chat with WayTara support, step by step: what it is about, which charge, then the message with photos. */
function NewChat() {
  const router = useRouter();
  const s = useStore();
  const { charge: from, topic, note } = useLocalSearchParams<{ charge?: string; topic?: string; note?: string }>();
  const first = PROBLEMS.find((p) => p.key === topic)?.key ?? null;
  const [problem, setProblem] = React.useState<Problem | null>(first);
  const list = s.charges.filter((c, i) => i < 3 || c.id === from);
  // which charge: given when opened from a receipt; asked when there are charges; none otherwise
  const [charge, setCharge] = React.useState<string | null>(from ?? (list.length ? null : NONE));
  const [busy, setBusy] = React.useState(false);
  const scroller = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const picked = list.find((c) => c.id === charge);
  const ready = !!problem && charge !== null;
  const hello = s.name ? `Hi ${s.name.split(" ")[0]}! ` : "Hi! ";
  const send = async (text: string, files: Pick[]) => {
    if (!problem) return false;
    if (problem === "other" && text.length < 10 && !files.length) {
      say("Tell us a little more", "A few words help our team understand what happened.");
      return false;
    }
    setBusy(true);
    const r = await s.addReport(problem, text || PROBLEM_NAME[problem], charge && charge !== NONE ? charge : undefined, files);
    setBusy(false);
    if ("error" in r) {
      say("Your message was not sent", r.error);
      return false;
    }
    haptic.good();
    router.replace(`/ticket?id=${r.id}`);
    return true;
  };
  return (
    <ChatFrame
      title="WayTara Support"
      sub="We usually reply within a few hours"
      onClose={() => goBack(router, "/help")}
      scroller={scroller}
      bottom={ready ? <Composer placeholder="Tell us what happened" busy={busy} onSend={send} starter={note} /> : null}
    >
      <Bubble me={false} text={`${hello}What do you need help with?`} />
      {problem ? (
        <Bubble me text={PROBLEM_NAME[problem]} />
      ) : (
        <Replies list={PROBLEMS.map((p) => ({ key: p.key, title: p.title, icon: ICON[p.key] }))} onPick={(k) => setProblem(k as Problem)} />
      )}
      {problem && problem === "broken" ? <Bubble me={false} text="Please do not touch a damaged charger. If there is smoke, fire or sparks, move away and call 112." /> : null}
      {problem && list.length ? (
        <>
          <Bubble me={false} text="Which charge is it about?" />
          {charge === null ? (
            <Replies
              list={[...list.map((c) => ({ key: c.id, title: `${c.c.site}, ${timeText(c.end)} · ${c.why === "nostart" ? "did not start" : kwhText(c.kwh)}`, icon: Zap })), { key: NONE, title: "Not about a charge", icon: CircleOff }]}
              onPick={setCharge}
            />
          ) : (
            <Bubble me text={picked ? `${picked.c.site}, ${timeText(picked.end)}` : "Not about a charge"} />
          )}
        </>
      ) : null}
      {ready ? <Bubble me={false} text="Tell us what happened. You can add photos or a PDF, like a screenshot or the charger's screen." /> : null}
    </ChatFrame>
  );
}

export default gated(NewChat);
