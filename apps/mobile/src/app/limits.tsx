import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Hand } from "lucide-react-native";
import type { Charge } from "@/data/account";
import { placeText } from "@/data/chargers";
import { LIVE } from "@/data/live/on";
import { useStore } from "@/data/store";
import { LimitBars, LimitFields, limitsFrom, textsOf } from "@/screens/limit-fields";
import { goBack } from "@/ui/back";
import { Button } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Group, Page, Row } from "@/ui/page";
import { Bar } from "@/ui/parts";
import { useSave } from "@/ui/save";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

const inset = { padding: space.l, gap: space.l } as const;

/** The driver's own limits, what is used of them, and the free kWh a site gives. */
function Limits() {
  const router = useRouter();
  const s = useStore();
  const [text, setText] = React.useState(() => textsOf(s.limits));
  const next = limitsFrom(text);
  const changed = JSON.stringify(next) !== JSON.stringify(s.limits);
  const free = s.chargers.filter((c) => c.free && (c.free.day !== null || c.free.month !== null));
  const [busy, save] = useSave();
  return (
    <Page
      title="Limits"
      foot={
        <Button
          title={busy ? "Saving" : next ? "Save" : "Enter a number above 0"}
          disabled={!next || !changed || busy}
          onPress={() => {
            if (!next) return;
            void save(
              () => s.saveLimits(next),
              () => {
                haptic.good();
                goBack(router, "/profile");
              },
            );
          }}
        />
      }
    >
      <Group title="Used so far">
        <View style={inset}>
          <LimitBars limits={s.limits} used={s.used} />
        </View>
      </Group>
      <History charges={s.charges} />
      <Group title="Your own limits" note="For the charges you pay for. Leave a field empty for no limit.">
        <View style={inset}>
          <LimitFields value={text} onChange={setText} />
        </View>
      </Group>
      {/* on the website the server always keeps to the limit */}
      {LIVE ? null : (
        <Group>
          <Row icon={Hand} title="Stop at the limit" sub={s.limitStops ? "Charging ends when a limit is reached" : "Charging goes on, the limit is only shown"} toggle={s.limitStops} onToggle={s.setLimitStops} />
        </Group>
      )}
      {free.length ? (
        <Group title="Free kWh from a site" note="Set by the owner of the charger.">
          {free.map((c) => (
            <View key={c.id} style={inset}>
              <T s="headline">{c.site}</T>
              {c.free!.day === null ? null : <Bar label="Today" used={c.free!.dayUsed} of={c.free!.day} />}
              {c.free!.month === null ? null : <Bar label="This month" used={c.free!.monthUsed} of={c.free!.month} />}
              <T s="footnote" c={color.text2}>
                {placeText(c)}
              </T>
            </View>
          ))}
        </Group>
      ) : null}
    </Page>
  );
}

/** What was charged on each day of the last 30, newest first: the history behind the bars. */
function History({ charges }: { charges: Charge[] }) {
  const since = Date.now() - 30 * 86_400_000;
  const days = new Map<string, { at: number; kwh: number; n: number }>();
  for (const c of charges) {
    if (c.end < since) continue;
    const d = new Date(c.end);
    const key = d.toDateString();
    const x = days.get(key) ?? { at: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), kwh: 0, n: 0 };
    days.set(key, { ...x, kwh: x.kwh + c.kwh, n: x.n + 1 });
  }
  const list = [...days.values()].sort((a, b) => b.at - a.at);
  if (!list.length) return null;
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86_400_000).toDateString();
  const name = (at: number) => (new Date(at).toDateString() === today ? "Today" : new Date(at).toDateString() === yesterday ? "Yesterday" : new Date(at).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }));
  return (
    <Group title="Last 30 days">
      {list.map((d) => (
        <Row key={d.at} title={name(d.at)} sub={d.n === 1 ? "1 charge" : `${d.n} charges`} value={`${Math.round(d.kwh * 10) / 10} kWh`} />
      ))}
    </Group>
  );
}

export default gated(Limits);
