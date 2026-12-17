import { useWindowDimensions, View } from "react-native";
import { Delete } from "lucide-react-native";
import { typeKey } from "@/data/chargers";
import { Press } from "./buttons";
import { haptic } from "./haptics";
import { T } from "./text";
import { color, radius, space } from "./tokens";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];

/** A short phone gets smaller keys and gaps, never below the 44 pt a finger needs. */
export const useShort = () => useWindowDimensions().height < 740;

/** The app's own keypad for rupees. `fresh`: the suggested amount is replaced by the first digit typed. */
export function Keypad({ value, fresh, onChange }: { value: string; fresh?: boolean; onChange: (v: string) => void }) {
  const short = useShort();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: short ? space.s : space.m }}>
      {KEYS.map((k) => (
        <Press
          key={k}
          label={k === "del" ? "Delete" : k === "." ? "Decimal point" : k}
          buzz={false}
          onPress={() => {
            haptic.pick();
            onChange(fresh ? (k === "del" ? "" : typeKey("", k)) : typeKey(value, k));
          }}
          style={{ width: "30.5%" }}
        >
          <View style={{ height: short ? 46 : 52, borderRadius: radius.inner, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: k === "del" ? "transparent" : color.fill }}>
            {k === "del" ? (
              <View>
                <Delete size={24} strokeWidth={1.75} color={color.text} />
              </View>
            ) : (
              <T s="title2" maxFontSizeMultiplier={1.2}>
                {k}
              </T>
            )}
          </View>
        </Press>
      ))}
    </View>
  );
}
