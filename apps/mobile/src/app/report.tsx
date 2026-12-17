import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Check } from "lucide-react-native";
import { PROBLEMS, reportOk, type Problem } from "@/data/help";
import { kwhText } from "@/data/money";
import { timeText, useStore } from "@/data/store";
import { goBack } from "@/ui/back";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Choice, Group, Page } from "@/ui/page";
import { Badge } from "@/ui/parts";
import { useSave } from "@/ui/save";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

/** What went wrong, with which charge, and some words about it. */
function ReportPage() {
  const router = useRouter();
  const s = useStore();
  const { charge: from } = useLocalSearchParams<{ charge?: string }>();
  const [problem, setProblem] = React.useState<Problem | null>(null);
  const [charge, setCharge] = React.useState(from ?? "");
  const [text, setText] = React.useState("");
  const [sent, setSent] = React.useState<{ id: string; no: string } | null>(null);
  const [busy, save] = useSave();
  // the last three, and the one this was opened from
  const list = s.charges.filter((c, i) => i < 3 || c.id === from);

  if (sent)
    return (
      <Page title="Report a problem" foot={
          <View style={{ flexDirection: "row", gap: space.m }}>
            <Button title="See the report" quiet onPress={() => router.replace(`/ticket?id=${sent.id}`)} style={{ flex: 1 }} />
            <Button title="Done" onPress={() => goBack(router, "/help")} style={{ flex: 1 }} />
          </View>
        }>
        <View accessibilityLiveRegion="polite" style={{ alignItems: "center", padding: pad, paddingTop: 72 }}>
          <Badge icon={Check} at={56} bg={color.green} />
          <T s="title2" center style={{ marginTop: space.l }}>
            We have your report
          </T>
          <T s="subhead" c={color.text2} center style={{ marginTop: space.xs }}>
            Number {sent.no}. We look into it. The answer comes here, under Help, and by email.
          </T>
        </View>
      </Page>
    );
  const ok = reportOk(problem, text);
  return (
    <Page
      title="Report a problem"
      foot={
        <Button
          title={busy ? "Sending" : !problem ? "Choose what went wrong" : ok ? "Send" : "Write a few words"}
          disabled={!ok || busy}
          onPress={() => {
            if (!problem) return;
            void save(async () => {
              const r = await s.addReport(problem, text.trim(), charge || undefined);
              if ("error" in r) return r.error;
              setSent(r);
              haptic.good();
              return null;
            });
          }}
        />
      }
    >
      <Group title="What went wrong?" note={problem === "broken" ? "Please do not touch a damaged charger. If there is smoke or fire, move away and call 112." : undefined}>
        {PROBLEMS.map((p) => (
          <Choice key={p.key} title={p.title} on={p.key === problem} onPress={() => setProblem(p.key)} />
        ))}
      </Group>
      {list.length ? (
        <Group title="Which charge?">
          {list.map((c) => (
            <Choice key={c.id} title={c.c.site} sub={`${timeText(c.end)} · ${c.why === "nostart" ? "did not start" : kwhText(c.kwh)}`} on={charge === c.id} onPress={() => setCharge(c.id)} />
          ))}
          <Choice title="Not about one of these" on={!charge} onPress={() => setCharge("")} />
        </Group>
      ) : null}
      <View>
        <T s="footnote" c={color.text2} style={{ marginLeft: space.l, marginBottom: space.s }}>
          {problem === "other" ? "Tell us more" : "Tell us more, if you like"}
        </T>
        <Field label="Tell us more" placeholder="What happened?" value={text} onChangeText={setText} multiline maxLength={1000} textAlignVertical="top" style={{ height: 112, paddingTop: 14, paddingBottom: 14 }} />
      </View>
    </Page>
  );
}

export default gated(ReportPage);
