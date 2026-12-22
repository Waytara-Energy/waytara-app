import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { PROBLEMS, reportOk, STARTER, type Problem } from "@/data/help";
import { kwhText } from "@/data/money";
import { timeText, useStore } from "@/data/store";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Choice, Group, Page } from "@/ui/page";
import { useSave } from "@/ui/save";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** What went wrong, with which charge, and some words about it. */
function ReportPage() {
  const router = useRouter();
  const s = useStore();
  const { charge: from } = useLocalSearchParams<{ charge?: string }>();
  const [problem, setProblem] = React.useState<Problem | null>(null);
  const [charge, setCharge] = React.useState(from ?? "");
  const [text, setText] = React.useState("");
  const [busy, save] = useSave();
  // the last three, and the one this was opened from
  const list = s.charges.filter((c, i) => i < 3 || c.id === from);

  const pick = (p: Problem) => {
    // a starter message, unless the driver already wrote their own
    if (!text.trim() || Object.values(STARTER).includes(text)) setText(STARTER[p]);
    setProblem(p);
  };
  const ok = reportOk(problem, text);
  return (
    <Page
      title="New chat"
      foot={
        <Button
          title={busy ? "Sending" : !problem ? "Choose a topic" : ok ? "Send" : "Write a few words"}
          disabled={!ok || busy}
          onPress={() => {
            if (!problem) return;
            void save(async () => {
              const r = await s.addReport(problem, text.trim(), charge || undefined);
              if ("error" in r) return r.error;
              haptic.good();
              // straight into the chat, where our answer comes
              router.replace(`/ticket?id=${r.id}`);
              return null;
            });
          }}
        />
      }
    >
      <Group title="What is it about?" note={problem === "broken" ? "Please do not touch a damaged charger. If there is smoke or fire, move away and call 112." : undefined}>
        {PROBLEMS.map((p) => (
          <Choice key={p.key} title={p.title} on={p.key === problem} onPress={() => pick(p.key)} />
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
          Your message
        </T>
        <Field label="Tell us more" placeholder="What happened?" value={text} onChangeText={setText} multiline maxLength={1000} textAlignVertical="top" style={{ height: 112, paddingTop: 14, paddingBottom: 14 }} />
      </View>
    </Page>
  );
}

export default gated(ReportPage);
