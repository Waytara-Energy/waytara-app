import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Check } from "lucide-react-native";
import { Press } from "./buttons";
import { setAccent, useAccent } from "./look";
import { T } from "./text";
import { accentSwatch, color, space, type Accent } from "./tokens";

const NAMES: Record<Accent, [string, string]> = { green: ["WayTara green", "The first colour"], sage: ["Sage", "Soft green, #76B19F"] };

/** The app's colour, in the profile: two round samples of the button gradient, the chosen one ticked. Dark or light follows the phone. */
export function AccentPick() {
  const now = useAccent();
  return (
    <View style={{ flexDirection: "row", gap: space.m, padding: space.l }}>
      {(["green", "sage"] as const).map((a) => {
        const sw = accentSwatch(a);
        const on = a === now;
        return (
          <Press key={a} label={`${NAMES[a][0]}${on ? ", chosen" : ""}`} selected={on} onPress={() => setAccent(a)} style={{ flex: 1 }}>
            <View style={{ alignItems: "center", gap: space.s, paddingVertical: space.m, borderRadius: 16, borderCurve: "continuous", borderWidth: on ? 1.5 : 1, borderColor: on ? sw.text : color.line, backgroundColor: on ? sw.tint : "transparent" }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
                <LinearGradient colors={[sw.top, sw.bottom]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
                {on ? <Check size={20} strokeWidth={3} color={sw.on} /> : null}
              </View>
              <T s="subhead" style={{ fontFamily: "Poppins_600SemiBold" }}>
                {NAMES[a][0]}
              </T>
              <T s="caption" c={color.text2}>
                {NAMES[a][1]}
              </T>
            </View>
          </Press>
        );
      })}
    </View>
  );
}
