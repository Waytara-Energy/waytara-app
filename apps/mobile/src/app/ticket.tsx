import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Check, CircleAlert, ReceiptText } from "lucide-react-native";
import { PROBLEM_NAME, STATE_NAME } from "@/data/help";
import { timeText, useStore } from "@/data/store";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Empty, Group, Page, Row } from "@/ui/page";
import { useSave } from "@/ui/save";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

/** One report: what was written on both sides, writing more, and saying that it is solved. */
function Ticket() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useStore();
  const r = s.reports.find((x) => x.id === id);
  const charge = s.charges.find((c) => c.id === r?.charge);
  const [text, setText] = React.useState("");
  const [busy, save] = useSave();

  const read = React.useEffectEvent(() => {
    if (r && !r.seen) s.readReport(r.id);
  });
  React.useEffect(() => read(), [r?.seen]);

  if (!r)
    return (
      <Page title="Report">
        <Empty icon={CircleAlert} title="Report not found" text="Open it again from Support." />
      </Page>
    );
  const open = r.state !== "closed";
  return (
    <Page
      title={PROBLEM_NAME[r.problem]}
      foot={
        r.state === "answered" && !text.trim() ? (
          <Button
            title="It is solved"
            icon={Check}
            disabled={busy}
            onPress={() => void save(() => s.closeReport(r.id), haptic.good)}
          />
        ) : open ? (
          <Button
            title="Send"
            disabled={text.trim().length < 2 || busy}
            onPress={() =>
              void save(
                () => s.writeReport(r.id, text.trim()),
                () => {
                  setText("");
                  haptic.good();
                },
              )
            }
          />
        ) : undefined
      }
    >
      <Group>
        <Row title={`No. ${r.no}`} sub={timeText(r.at)} value={STATE_NAME[r.state]} valueTint={r.state === "answered" ? color.greenText : undefined} />
        {charge ? <Row icon={ReceiptText} title={charge.c.site} sub={timeText(charge.end)} onPress={() => router.push(`/receipt/${charge.id}`)} /> : null}
      </Group>
      <View accessibilityLiveRegion="polite" style={{ gap: space.m }}>
        {r.messages.map((m, i) => (
          <View key={i} accessible accessibilityLabel={`${m.me ? "You" : "WayTara"}, ${timeText(m.at)}: ${m.text}`} style={{ alignSelf: m.me ? "flex-end" : "flex-start", maxWidth: "86%" }}>
            <View style={{ padding: space.l, paddingVertical: space.m, borderRadius: pad, borderCurve: "continuous", borderBottomRightRadius: m.me ? 6 : pad, borderBottomLeftRadius: m.me ? pad : 6, backgroundColor: m.me ? color.green : color.fill }}>
              <T s="subhead" c={m.me ? color.onGreen : color.text}>{m.text}</T>
            </View>
            <T s="caption" c={color.text3} style={{ marginTop: space.xs, marginHorizontal: space.s, textAlign: m.me ? "right" : "left" }}>
              {m.me ? "" : "WayTara · "}
              {timeText(m.at)}
            </T>
          </View>
        ))}
        {r.state === "sent" ? (
          <T s="footnote" c={color.text2} center style={{ marginTop: space.s }}>
            We look into it. The answer comes here and by email.
          </T>
        ) : null}
        {r.state === "closed" ? (
          <T s="footnote" c={color.text2} center style={{ marginTop: space.s }}>
            Solved. Is it back? Report it again in Help.
          </T>
        ) : null}
      </View>
      {open ? <Field label="Write to WayTara" placeholder={r.state === "answered" ? "Not solved? Write here" : "Add something"} value={text} onChangeText={setText} multiline maxLength={1000} textAlignVertical="top" style={{ height: 84, paddingTop: 14, paddingBottom: 14 }} /> : null}
    </Page>
  );
}

export default gated(Ticket);
