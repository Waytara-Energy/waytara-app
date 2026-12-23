import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { Charger } from "@/data/chargers";

/** What a charger looks like: a standing DC charger (the fleet kind), a wall box, or a smart socket. */
export type Kind = "dc" | "wall" | "socket";

export const kindOf = (c: Pick<Charger, "current" | "plug"> & { mount?: Charger["mount"] }): Kind =>
  /socket/i.test(c.plug ?? "") ? "socket" : c.mount === "Wall mount" ? "wall" : c.mount === "Stand" ? "dc" : c.current === "DC" ? "dc" : "wall";

/** A small drawing of the charger's kind, in the colour of its state. */
export function KindIcon({ kind, at = 18, ink }: { kind: Kind; at?: number; ink: string }) {
  const line = { stroke: ink, strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  return (
    <Svg width={at} height={at} viewBox="0 0 24 24">
      {kind === "dc" ? (
        <>
          {/* a standing charger with a screen and its cable */}
          <Rect x={5} y={2.5} width={10} height={18.5} rx={2} {...line} />
          <Rect x={7.5} y={5.5} width={5} height={4} rx={0.8} fill={ink} />
          <Path d="M15 11.5h2.2a1.8 1.8 0 0 1 1.8 1.8V18a1.5 1.5 0 0 0 3 0v-5" {...line} />
          <Path d="M3 21h14" {...line} />
        </>
      ) : kind === "wall" ? (
        <>
          {/* a box on the wall, its cable hanging down */}
          <Rect x={4} y={2.5} width={13} height={13} rx={3} {...line} />
          <Path d="M11.3 6 9.2 9.4h2.6l-2.1 3.4" {...line} />
          <Path d="M10.5 15.5v2.5a3 3 0 0 0 3 3h3.5a2 2 0 0 0 2-2v-1.5" {...line} />
        </>
      ) : (
        <>
          {/* an Indian three-pin socket */}
          <Rect x={3} y={3} width={18} height={18} rx={5} {...line} />
          <Circle cx={12} cy={8.6} r={1.7} fill={ink} />
          <Circle cx={8.4} cy={14.6} r={1.4} fill={ink} />
          <Circle cx={15.6} cy={14.6} r={1.4} fill={ink} />
        </>
      )}
    </Svg>
  );
}
