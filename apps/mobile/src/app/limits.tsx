import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Hand } from "lucide-react-native";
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

export default gated(Limits);
