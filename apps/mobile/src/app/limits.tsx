import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Hand } from "lucide-react-native";
import { CHARGERS } from "@/data/chargers";
import { useStore } from "@/data/store";
import { LimitBars, LimitFields, limitsFrom, textsOf } from "@/screens/limit-fields";
import { Button } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { Group, Page, Row } from "@/ui/page";
import { Bar } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

const inset = { padding: space.l, gap: space.l } as const;

/** The driver's own limits, what is used of them, and the free kWh a site gives. */
export default function Limits() {
  const router = useRouter();
  const s = useStore();
  const [text, setText] = React.useState(() => textsOf(s.limits));
  const next = limitsFrom(text);
  const changed = JSON.stringify(next) !== JSON.stringify(s.limits);
  const free = CHARGERS.filter((c) => c.free);
  return (
    <Page
      title="Limits"
      foot={
        <Button
          title={next ? "Save" : "Enter a number above 0"}
          disabled={!next || !changed}
          onPress={() => {
            if (!next) return;
            s.setLimits(next);
            haptic.good();
            router.back();
          }}
        />
      }
    >
      <Group title="Used so far">
        <View style={inset}>
          <LimitBars limits={s.limits} used={s.used} />
        </View>
      </Group>
      <Group title="Your own limits" note="For the charges you pay for. Leave a field empty for no limit.">
        <View style={inset}>
          <LimitFields value={text} onChange={setText} />
        </View>
      </Group>
      <Group>
        <Row icon={Hand} title="Stop at the limit" sub={s.limitStops ? "Charging ends when a limit is reached" : "Charging goes on, the limit is only shown"} toggle={s.limitStops} onToggle={s.setLimitStops} />
      </Group>
      {free.length ? (
        <Group title="Free kWh from a site" note="Set by the owner of the charger.">
          {free.map((c) => (
            <View key={c.id} style={inset}>
              <T s="headline">{c.site}</T>
              <Bar label="Today" used={c.free!.dayUsed} of={c.free!.day} />
              <Bar label="This month" used={c.free!.monthUsed} of={c.free!.month} />
              <T s="footnote" c={color.text2}>
                {c.label}, {c.area}
              </T>
            </View>
          ))}
        </Group>
      ) : null}
    </Page>
  );
}
