import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Check } from "lucide-react-native";
import { PROBLEMS, reportOk, type Problem } from "@/data/help";
import { kwhText } from "@/data/money";
import { timeText, useStore } from "@/data/store";
import { Button, Press } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/haptics";
import { Group, Page } from "@/ui/page";
import { Badge, Tick } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

/** What went wrong, with which charge, and some words about it. */
export default function ReportPage() {
  const router = useRouter();
  const s = useStore();
  const { charge: from } = useLocalSearchParams<{ charge?: string }>();
  const [problem, setProblem] = React.useState<Problem | null>(null);
  const [charge, setCharge] = React.useState(from ?? "");
  const [text, setText] = React.useState("");
  const [sent, setSent] = React.useState<string | null>(null);
  // the last three, and the one this was opened from
  const list = s.charges.filter((c, i) => i < 3 || c.id === from);

  if (sent)
    return (
      <Page title="Report a problem" foot={
          <View style={{ flexDirection: "row", gap: space.m }}>
            <Button title="See the report" quiet onPress={() => router.replace(`/ticket?id=${sent}`)} style={{ flex: 1 }} />
            <Button title="Done" onPress={() => router.back()} style={{ flex: 1 }} />
          </View>
        }>
        <View accessibilityLiveRegion="polite" style={{ alignItems: "center", padding: pad, paddingTop: 72 }}>
          <Badge icon={Check} at={56} bg={color.green} />
          <T s="title2" center style={{ marginTop: space.l }}>
            We have your report
          </T>
          <T s="subhead" c={color.text2} center style={{ marginTop: space.xs }}>
            Number {sent}. We look into it. The answer comes here, under Help, and by email.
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
          title={!problem ? "Choose what went wrong" : ok ? "Send" : "Write a few words"}
          disabled={!ok}
          onPress={() => {
            if (!problem) return;
            haptic.good();
            setSent(s.addReport(problem, text.trim(), charge || undefined));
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

function Choice({ title, sub, on, onPress }: { title: string; sub?: string; on: boolean; onPress: () => void }) {
  return (
    <Press
      label={sub ? `${title}, ${sub}` : title}
      selected={on}
      buzz={false}
      onPress={() => {
        haptic.pick();
        onPress();
      }}
    >
      <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m - 2 }}>
        <View style={{ flex: 1 }}>
          <T s="body">{title}</T>
          {sub ? (
            <T s="footnote" c={color.text2}>
              {sub}
            </T>
          ) : null}
        </View>
        <Tick on={on} />
      </View>
    </Press>
  );
}
