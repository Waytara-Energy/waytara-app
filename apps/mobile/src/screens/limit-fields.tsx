import { View } from "react-native";
import { Minus, Plus } from "lucide-react-native";
import { LIMIT_NAME, limitsText, minuteText, readLimit, stepMinute, todayLimit, type Extras, type Limits, type Used } from "@/data/limits";
import { Circle } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Bar } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

export type LimitTexts = Record<keyof Limits, string>;
export const textsOf = (l: Limits): LimitTexts => ({ day: l.day?.toString() ?? "", week: l.week?.toString() ?? "", month: l.month?.toString() ?? "" });
/** The limits that were typed, or null when one of them is not a number above 0. */
export function limitsFrom(t: LimitTexts): Limits | null {
  const [day, week, month] = [readLimit(t.day), readLimit(t.week), readLimit(t.month)];
  return day === undefined || week === undefined || month === undefined ? null : { day, week, month };
}

/** kWh for a day, a week and a month. Empty means no limit. */
export function LimitFields({ value, onChange }: { value: LimitTexts; onChange: (v: LimitTexts) => void }) {
  return (
    <View style={{ gap: space.m }}>
      {LIMIT_NAME.map(([k, name]) => (
        <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
          <T s="body" style={{ width: 92 }}>
            {name}
          </T>
          <View style={{ flex: 1 }}>
            <Field label={`kWh ${name.toLowerCase()}`} placeholder="No limit" value={value[k]} onChangeText={(v) => onChange({ ...value, [k]: v.replace(/[^\d.,]/g, "") })} keyboardType="decimal-pad" maxLength={6} />
          </View>
          <T s="subhead" c={color.text2}>
            kWh
          </T>
        </View>
      ))}
    </View>
  );
}

/** How much of each limit is used; a line of text without any. */
export function LimitBars({ limits, used, extras }: { limits: Limits; used: Used; extras?: Extras }) {
  const set = LIMIT_NAME.filter(([k]) => limits[k] !== null);
  if (!set.length)
    return (
      <T s="footnote" c={color.text2}>
        {limitsText(limits)}. {used.month.toFixed(1)} kWh this month.
      </T>
    );
  return (
    <View style={{ gap: space.l }}>
      {set.map(([k, , now]) => (
        <Bar key={k} label={k === "day" && extras?.carry ? "Today and left over" : now} used={used[k]} of={k === "day" ? todayLimit(limits.day!, !!extras?.carry, used, Date.now()) : limits[k]!} />
      ))}
      {extras?.extra ? <Bar label="Extra" used={extras.extraUsed} of={extras.extra} /> : null}
    </View>
  );
}

/** The hours somebody may charge between, in half hours. */
export function HoursFields({ value, onChange }: { value: { from: number; to: number }; onChange: (v: { from: number; to: number }) => void }) {
  const step = (k: "from" | "to", by: -30 | 30) => {
    const next = { ...value, [k]: stepMinute(value[k], by) };
    if (next.from !== next.to) onChange(next);
  };
  return (
    <View style={{ padding: space.l, gap: space.m }}>
      {(["from", "to"] as const).map((k) => (
        <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
          <T s="body" style={{ flex: 1 }}>
            {k === "from" ? "From" : "Until"}
          </T>
          <Circle icon={Minus} label={`${k === "from" ? "From" : "Until"}: half an hour earlier`} onPress={() => step(k, -30)} inCard at={44} />
          <T s="headline" center accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} style={{ width: 96, fontVariant: ["tabular-nums"] }}>
            {minuteText(value[k])}
          </T>
          <Circle icon={Plus} label={`${k === "from" ? "From" : "Until"}: half an hour later`} onPress={() => step(k, 30)} inCard at={44} />
        </View>
      ))}
      {value.to < value.from ? (
        <T s="footnote" c={color.text2}>
          Until {minuteText(value.to)} on the next day.
        </T>
      ) : null}
    </View>
  );
}
