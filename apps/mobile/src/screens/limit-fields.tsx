import { View } from "react-native";
import { LIMIT_NAME, limitsText, readLimit, type Limits, type Used } from "@/data/limits";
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
export function LimitBars({ limits, used }: { limits: Limits; used: Used }) {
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
        <Bar key={k} label={now} used={used[k]} of={limits[k]!} />
      ))}
    </View>
  );
}
