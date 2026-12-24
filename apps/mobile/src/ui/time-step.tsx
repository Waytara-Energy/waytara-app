import { View } from "react-native";
import { Minus, Plus } from "lucide-react-native";
import { clockText } from "@/data/manage";
import { Circle } from "./buttons";
import { T } from "./text";
import { color, radius, space } from "./tokens";

/** A time of day, changed in 30-minute steps with − and +; it goes round past midnight. "end" shows 24:00 as midnight at the end of the day. */
export function TimeStep({ label, value, onChange, end }: { label: string; value: number; onChange: (m: number) => void; end?: boolean }) {
  const step = (d: number) => {
    let m = value + d;
    if (end) m = m <= 0 ? 1440 : m > 1440 ? 30 : m;
    else m = (m + 1440) % 1440;
    onChange(m);
  };
  return (
    <View style={{ flex: 1, gap: space.xs }}>
      <T s="footnote" c={color.text2} style={{ marginLeft: space.s }}>
        {label}
      </T>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 4, borderRadius: radius.inner, backgroundColor: color.fill }}>
        <Circle icon={Minus} label={`${label} 30 minutes earlier`} at={36} onPress={() => step(-30)} inCard />
        <T s="headline" accessibilityLiveRegion="polite" style={{ fontVariant: ["tabular-nums"] }}>
          {clockText(value)}
        </T>
        <Circle icon={Plus} label={`${label} 30 minutes later`} at={36} onPress={() => step(30)} inCard />
      </View>
    </View>
  );
}
