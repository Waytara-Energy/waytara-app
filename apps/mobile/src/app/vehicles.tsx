import * as React from "react";
import { TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Car, Check, Plus, Trash2 } from "lucide-react-native";
import { upcoming } from "@/data/booking";
import { useStore } from "@/data/store";
import { carFacts, carName, plateOf, type Vehicle } from "@/data/vehicles";
import { Button, Press } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Empty, Group, Page } from "@/ui/page";
import { Badge } from "@/ui/parts";
import { done, say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, radius, size, space, type } from "@/ui/tokens";

/** All vehicles of this driver. The ticked one is used for the next charge or booking. */
function Vehicles() {
  const router = useRouter();
  const s = useStore();
  const remove = (v: Vehicle) => {
    if (s.cars.length < 2) return say("Keep one vehicle", "Add another one first, then remove this one.");
    if (upcoming(s.bookings).some((b) => carName(b.car) === carName(v))) return say("This vehicle has a booking", "Cancel the booking first.");
    sure(`Remove ${carName(v)}?`, "Past charges keep it on their receipts.", "Remove", () => void done(s.removeCar(v)));
  };
  return (
    <Page title="Vehicles" foot={<Button title="Add a vehicle" icon={Plus} onPress={() => router.push("/vehicle")} />}>
      {s.cars.length ? (
        <Group title="Tap the one you are charging" note="It is used for your next charge or booking, and written on the receipt.">
          {s.cars.map((v) => {
            const on = s.car === v;
            return (
              <View key={carName(v)} style={{ flexDirection: "row", alignItems: "center", paddingRight: space.s }}>
                <Press
                  label={carName(v)}
                  selected={on}
                  buzz={false}
                  onPress={() => {
                    haptic.pick();
                    s.pickCar(v);
                  }}
                  style={{ flex: 1 }}
                >
                  <View style={{ minHeight: 68, flexDirection: "row", alignItems: "center", gap: space.m, paddingLeft: space.l }}>
                    <Badge icon={Car} at={40} />
                    <View style={{ flex: 1 }}>
                      <T s="headline" numberOfLines={1}>
                        {v.model}
                      </T>
                      <T s="footnote" c={color.text2} numberOfLines={1}>
                        {[v.brand, v.variant, carFacts(v)].filter(Boolean).join(" · ")}
                      </T>
                      <Plate v={v} onSave={(p) => void done(s.setPlate(v, p))} />
                    </View>
                    <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? color.green : "transparent", borderWidth: on ? 0 : 1.5, borderColor: "rgba(255,255,255,0.4)" }}>{on ? <Check size={16} strokeWidth={3} color={color.text} /> : null}</View>
                  </View>
                </Press>
                <Press label={`Remove ${carName(v)}`} onPress={() => remove(v)}>
                  <View style={{ width: size.tap, height: size.tap, alignItems: "center", justifyContent: "center" }}>
                    <Trash2 size={18} strokeWidth={1.75} color={color.text3} />
                  </View>
                </Press>
              </View>
            );
          })}
        </Group>
      ) : (
        <Empty icon={Car} title="No vehicle yet" text="Add the electric car you charge." />
      )}
    </Page>
  );
}

/** The number plate under the car: shown on bookings, so the driver before knows which car comes next. */
function Plate({ v, onSave }: { v: Vehicle; onSave: (plate: string | null) => void }) {
  const [text, setText] = React.useState(v.plate ?? "");
  const save = () => {
    const p = text.trim() ? plateOf(text) : null;
    if (text.trim() && !p) return say("Check the number plate", "Letters and numbers only, for example TN 09 AB 1234.");
    if (p !== (v.plate ?? null)) onSave(p);
    setText(p ?? "");
  };
  return (
    <TextInput
      value={text}
      onChangeText={setText}
      onEndEditing={save}
      onSubmitEditing={save}
      placeholder="Add number plate"
      placeholderTextColor={color.text3}
      autoCapitalize="characters"
      autoCorrect={false}
      maxLength={13}
      returnKeyType="done"
      accessibilityLabel={`Number plate of ${carName(v)}`}
      style={[type.footnote, { alignSelf: "flex-start", marginTop: space.xs, minWidth: 150, paddingHorizontal: space.s, paddingVertical: 4, borderRadius: radius.inner / 2, borderWidth: 1, borderColor: color.line, color: color.text, fontFamily: "Poppins_600SemiBold", letterSpacing: 1 }]}
    />
  );
}

export default gated(Vehicles);
