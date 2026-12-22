import { View } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { T } from "./text";
import { color, radius, space } from "./tokens";

/** The face of a plug, as the driver sees the socket on the charger: our own simple drawings, one per kind used in India. */
type Kind = "Type 2" | "CCS2" | "CHAdeMO" | "GB/T" | "Bharat AC-001" | "Bharat DC-001" | "16 A socket";

const hole = (cx: number, cy: number, r: number, ink: string) => <Circle key={`${cx},${cy}`} cx={cx} cy={cy} r={r} fill="none" stroke={ink} strokeWidth={2} />;

/** Type 2: round with a flat top, seven pins. Used on its own (AC) and as the top half of CCS2. */
function TypeTwo({ ink, y = 0, dc }: { ink: string; y?: number; dc?: boolean }) {
  return (
    <G y={y}>
      <Path d="M14 10 H50 A26 26 0 1 1 14 10 Z" fill={ink} fillOpacity={0.12} stroke={ink} strokeWidth={2.5} strokeLinejoin="round" />
      {dc ? [hole(26, 18, 3, ink), hole(38, 18, 3, ink), hole(32, 36, 5, ink)] : [hole(26, 18, 3, ink), hole(38, 18, 3, ink), hole(20, 31, 4.5, ink), hole(32, 31, 4.5, ink), hole(44, 31, 4.5, ink), hole(26, 44, 4.5, ink), hole(38, 44, 4.5, ink)]}
    </G>
  );
}

function Face({ kind, ink }: { kind: Kind; ink: string }) {
  switch (kind) {
    case "Type 2":
      return <TypeTwo ink={ink} y={6} />;
    case "CCS2":
      return (
        <G>
          <G scale={0.8} x={6.4} y={-4}>
            <TypeTwo ink={ink} dc />
          </G>
          <Rect x={12} y={46} width={40} height={18} rx={9} fill={ink} fillOpacity={0.12} stroke={ink} strokeWidth={2.5} />
          {hole(23, 55, 5, ink)}
          {hole(41, 55, 5, ink)}
        </G>
      );
    case "CHAdeMO":
      return (
        <G>
          <Circle cx={32} cy={34} r={26} fill={ink} fillOpacity={0.12} stroke={ink} strokeWidth={2.5} />
          <Rect x={29} y={4} width={6} height={6} rx={1.5} fill={ink} />
          {hole(20, 34, 7, ink)}
          {hole(44, 34, 7, ink)}
          {hole(32, 20, 3, ink)}
          {hole(32, 48, 3, ink)}
          {hole(24, 22, 2, ink)}
          {hole(40, 22, 2, ink)}
          {hole(24, 46, 2, ink)}
          {hole(40, 46, 2, ink)}
        </G>
      );
    case "GB/T":
    case "Bharat DC-001":
      return (
        <G>
          <Circle cx={32} cy={34} r={26} fill={ink} fillOpacity={0.12} stroke={ink} strokeWidth={2.5} />
          {hole(21, 40, 6.5, ink)}
          {hole(43, 40, 6.5, ink)}
          {hole(32, 40, 3.5, ink)}
          {hole(24, 24, 2.5, ink)}
          {hole(32, 21, 2.5, ink)}
          {hole(40, 24, 2.5, ink)}
          {hole(26, 52, 2.5, ink)}
          {hole(38, 52, 2.5, ink)}
        </G>
      );
    case "Bharat AC-001":
      return (
        <G>
          <Circle cx={32} cy={34} r={26} fill={ink} fillOpacity={0.12} stroke={ink} strokeWidth={2.5} />
          {hole(32, 22, 5, ink)}
          {hole(21, 42, 5, ink)}
          {hole(43, 42, 5, ink)}
          {hole(32, 38, 2.5, ink)}
          {hole(32, 50, 2.5, ink)}
        </G>
      );
    case "16 A socket":
      return (
        <G>
          <Rect x={8} y={10} width={48} height={48} rx={12} fill={ink} fillOpacity={0.12} stroke={ink} strokeWidth={2.5} />
          {hole(32, 24, 5.5, ink)}
          {hole(22, 44, 4, ink)}
          {hole(42, 44, 4, ink)}
        </G>
      );
  }
}

const KINDS: Kind[] = ["Type 2", "CCS2", "CHAdeMO", "GB/T", "Bharat AC-001", "Bharat DC-001", "16 A socket"];
export const isPlug = (p: string): p is Kind => (KINDS as string[]).includes(p);

/** Just the drawing. */
export function PlugIcon({ plug, at = 40, ink = color.text }: { plug: string; at?: number; ink?: string }) {
  if (!isPlug(plug)) return null;
  return (
    <Svg width={at} height={at} viewBox="0 0 64 68">
      <Face kind={plug} ink={ink} />
    </Svg>
  );
}

/** The drawing on a tile with its name under it, like a chip to read at a glance. */
export function PlugTile({ plug, sub }: { plug: string; sub?: string }) {
  return (
    <View accessible accessibilityLabel={[plug, sub].filter(Boolean).join(", ")} style={{ alignItems: "center", gap: space.xs, paddingVertical: space.m, paddingHorizontal: space.s, minWidth: 92, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(255,255,255,0.06)" }}>
      <PlugIcon plug={plug} at={44} />
      <T s="footnote" maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold" }}>
        {plug}
      </T>
      {sub ? (
        <T s="caption" c={color.text2} maxFontSizeMultiplier={1.2}>
          {sub}
        </T>
      ) : null}
    </View>
  );
}
