import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Clock, Plus, Trash2, Zap } from "lucide-react-native";
import { bandsOverlap, bandWhen, can, DAY_NAME, type Band } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { goBack } from "@/ui/back";
import { Button, Circle } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/haptics";
import { Empty, Group, Page } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { say } from "@/ui/say";
import { T } from "@/ui/text";
import { TimeStep } from "@/ui/time-step";
import { color, radius, space } from "@/ui/tokens";

const MOST = 6;
type Draft = { days: Band["days"]; hours: [number, number]; price: string };

/** Peak and off-peak prices of one charger: on some days and hours a higher or lower ₹/kWh than usual. */
export default function Prices() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const m = useManage();
  const c = m.charger(id);
  const [list, setList] = React.useState<Draft[]>(() => (c?.bands ?? []).map((b) => ({ days: b.days, hours: b.hours, price: String(b.price) })));
  const [busy, setBusy] = React.useState(false);
  if (!c || !can(m.seat, "price"))
    return (
      <Page back="/manage" title="Peak and off-peak">
        <Empty icon={Zap} title="For the owner or manager" text="The site's owner or manager changes prices." />
      </Page>
    );
  const change = (i: number, d: Partial<Draft>) => setList((x) => x.map((b, j) => (j === i ? { ...b, ...d } : b)));
  const add = () => {
    if (list.length >= MOST) return say(`Up to ${MOST} price times`, "Remove one first.");
    haptic.pick();
    // the first is the evening peak, the next the night
    const next: Draft = list.length === 0 ? { days: "weekdays", hours: [1080, 1320], price: String(Math.round(c.price * 1.2)) } : { days: "all", hours: [1380, 360], price: String(Math.max(1, Math.round(c.price * 0.8))) };
    setList([...list, next]);
  };
  const save = async () => {
    const bands: Band[] = [];
    for (const b of list) {
      const n = Number(b.price.replace(",", "."));
      if (!(n >= 1 && n <= 100)) return say("Check the prices", "Each price is between ₹1 and ₹100 per kWh.");
      if (b.hours[0] === b.hours[1] % 1440) return say("Check the times", "A price time needs a start and an end.");
      bands.push({ days: b.days, hours: [b.hours[0], b.hours[1]], price: Math.round(n * 100) / 100 });
    }
    for (let i = 0; i < bands.length; i++)
      for (let j = i + 1; j < bands.length; j++)
        if (bandsOverlap(bands[i], bands[j])) return say("Two price times overlap", `${bandWhen(bands[i])} and ${bandWhen(bands[j])} share some hours. Change one of them.`);
    setBusy(true);
    const wrong = await m.setBands(c.id, bands);
    setBusy(false);
    if (wrong) return say("Not saved", wrong);
    haptic.good();
    goBack(router, `/manage/charger/${c.id}`);
  };
  return (
    <Page back={`/manage/charger/${c.id}`} title="Peak and off-peak" right={<Circle icon={Plus} label="Add a price time" onPress={add} inCard />} foot={<Button title={busy ? "Saving" : "Save"} disabled={busy} onPress={() => void save()} />}>
      <T s="subhead" c={color.text2} style={{ marginHorizontal: space.l }}>
        {`${c.name}'s usual price is ₹${c.price}/kWh. Set a higher price for busy hours or a lower one for quiet hours. A driver pays the price of the time their charge starts. Prices are before GST.`}
      </T>
      {list.length === 0 ? <Empty icon={Clock} title="Usual price all day" text="Press + to add a busy-hours or quiet-hours price." /> : null}
      {list.map((b, i) => {
        const n = Number(b.price.replace(",", "."));
        const tag = n > c.price ? "Peak" : n < c.price ? "Off-peak" : "Same as usual";
        return (
          <Group key={i} title={`${tag} · ${DAY_NAME[b.days]}`}>
            <View style={{ padding: space.l, gap: space.l }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s }}>
                {(Object.keys(DAY_NAME) as Band["days"][]).map((d) => (
                  <Chip key={d} title={DAY_NAME[d]} on={b.days === d} onPress={() => change(i, { days: d })} />
                ))}
              </View>
              <View style={{ flexDirection: "row", gap: space.m }}>
                <TimeStep label="From" value={b.hours[0]} onChange={(v) => change(i, { hours: [v, b.hours[1]] })} />
                <TimeStep label="To" value={b.hours[1]} end onChange={(v) => change(i, { hours: [b.hours[0], v] })} />
              </View>
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.m }}>
                <View style={{ flex: 1 }}>
                  <Field label="Price per kWh" lead="₹" value={b.price} onChangeText={(v) => change(i, { price: v.replace(/[^\d.,]/g, "") })} keyboardType="decimal-pad" maxLength={6} />
                </View>
                <View style={{ borderRadius: radius.inner }}>
                  <Circle icon={Trash2} label="Remove this price time" tint={color.red} onPress={() => setList(list.filter((_, j) => j !== i))} inCard />
                </View>
              </View>
            </View>
          </Group>
        );
      })}
    </Page>
  );
}
