import * as React from "react";
import { View } from "react-native";
import { Car, Check, ChevronRight, PlugZap, type LucideIcon } from "lucide-react-native";
import { carName, type Vehicle } from "@/data/vehicles";
import { Press } from "./buttons";
import { haptic } from "./haptics";
import { T } from "./text";
import { color, size, space } from "./tokens";

/** A choice in a row of choices. */
export function Chip({ title, label, on, onPress }: { title: string; label?: string; on?: boolean; onPress: () => void }) {
  return (
    <Press
      label={label ?? title}
      selected={on}
      buzz={false}
      onPress={() => {
        haptic.pick();
        onPress();
      }}
    >
      <View style={{ height: size.tap, paddingHorizontal: space.l, borderRadius: size.tap / 2, justifyContent: "center", backgroundColor: on ? color.text : color.fill }}>
        <T s="subhead" c={on ? color.bg : color.text} maxFontSizeMultiplier={1.3} style={{ fontFamily: "Poppins_500Medium" }}>
          {title}
        </T>
      </View>
    </Press>
  );
}

/** A state where a button will be: the charger tells the app when the car is plugged in. */
export function PlugIn() {
  return (
    <View accessible accessibilityLabel="Waiting for your car. Plug it in." style={{ flex: 1, minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.s, borderRadius: 26, borderWidth: 1, borderStyle: "dashed", borderColor: color.ring }}>
      <View>
        <PlugZap size={20} color={color.text} />
      </View>
      <T s="headline">Plug in your car</T>
    </View>
  );
}

/** The vehicle this is for; pressing it opens the list to choose another. */
export function CarLine({ car, onPress }: { car: Vehicle; onPress: () => void }) {
  return (
    <Press label={`Vehicle: ${carName(car)}. Change`} onPress={onPress} buzz={false} slop={12} style={{ alignSelf: "flex-start", marginTop: space.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 20 }}>
        <View>
          <Car size={16} color={color.greenText} />
        </View>
        <T s="footnote" c={color.greenText} numberOfLines={1} style={{ flexShrink: 1 }}>
          {carName(car)}
        </T>
        <View>
          <ChevronRight size={14} color={color.greenText} />
        </View>
      </View>
    </Press>
  );
}

/** An icon in a filled circle, at the top of a message or in front of a row. */
export function Badge({ icon: Icon, at = 40, bg = color.fill, ink: inkIn }: { icon: LucideIcon; at?: number; bg?: string; ink?: string }) {
  // on the accent, the accent's own text colour
  const ink = inkIn ?? (bg === color.green ? color.onGreen : color.text);
  return (
    <View style={{ width: at, height: at, borderRadius: at / 2, alignItems: "center", justifyContent: "center", backgroundColor: bg }}>
      <Icon size={Math.round(at * 0.46)} strokeWidth={1.75} color={ink} />
    </View>
  );
}

/** Chosen or not, at the end of a row. */
export function Tick({ on }: { on: boolean }) {
  return <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? color.green : "transparent", borderWidth: on ? 0 : 1.5, borderColor: color.ring }}>{on ? <Check size={16} strokeWidth={3} color={color.onGreen} /> : null}</View>;
}

/** How much of a limit is used. */
export function Bar({ label, used, of }: { label: string; used: number; of: number }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${used} of ${of} kilowatt hours used`}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <T s="footnote" c={color.text2}>
          {label}
        </T>
        <T s="footnote" c={color.text2}>
          {used} of {of} kWh used
        </T>
      </View>
      <View style={{ height: 6, borderRadius: 3, marginTop: space.s, backgroundColor: color.fill, overflow: "hidden" }}>
        <View style={{ width: `${Math.min(100, (used / of) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: color.greenText }} />
      </View>
    </View>
  );
}
