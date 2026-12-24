import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Car, Check, Plus, Trash2 } from "lucide-react-native";
import { upcoming } from "@/data/booking";
import { useStore } from "@/data/store";
import { carPicture } from "@/data/car-picture";
import { carFacts, carName, type Vehicle } from "@/data/vehicles";
import { PlateSheet } from "@/screens/vehicle";
import { CarPictureView } from "@/ui/car-picture";
import { Button, Press } from "@/ui/buttons";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Empty, Page } from "@/ui/page";
import { Badge } from "@/ui/parts";
import { done, say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, pad, size, space } from "@/ui/tokens";

/** All vehicles of this driver, each with its picture, like the profile. The ticked one is used for the next charge or booking. */
function Vehicles() {
  const router = useRouter();
  const s = useStore();
  const [plateFor, setPlateFor] = React.useState<Vehicle | null>(null);
  const remove = (v: Vehicle) => {
    if (s.cars.length < 2) return say("Keep one vehicle", "Add another one first, then remove this one.");
    if (upcoming(s.bookings).some((b) => carName(b.car) === carName(v))) return say("This vehicle has a booking", "Cancel the booking first.");
    sure(`Remove ${carName(v)}?`, "Past charges keep it on their receipts.", "Remove", () => void done(s.removeCar(v)));
  };
  return (
    <Page title="Vehicles" foot={<Button title="Add a vehicle" icon={Plus} onPress={() => router.push("/vehicle")} />}>
      {s.cars.length ? (
        <View style={{ gap: space.m }}>
          <T s="footnote" c={color.text2} style={{ paddingHorizontal: space.xs }}>
            Tap the one you are charging. It is used for your next charge or booking, and written on the receipt.
          </T>
          {s.cars.map((v) => (
            <CarCard key={carName(v)} v={v} on={s.car === v} onPick={() => s.pickCar(v)} onRemove={() => remove(v)} onPlate={() => setPlateFor(v)} />
          ))}
        </View>
      ) : (
        <Empty icon={Car} title="No vehicle yet" text="Add the electric car you charge." />
      )}
      <PlateSheet
        car={plateFor}
        onClose={() => setPlateFor(null)}
        onSave={(p) => {
          const v = plateFor;
          setPlateFor(null);
          if (v) void done(s.setPlate(v, p));
        }}
      />
    </Page>
  );
}

function CarCard({ v, on, onPick, onRemove, onPlate }: { v: Vehicle; on: boolean; onPick: () => void; onRemove: () => void; onPlate: () => void }) {
  const pic = !!carPicture(v);
  return (
    <View style={{ borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: on ? 1.5 : 1, borderColor: on ? color.green : color.line, overflow: "hidden" }}>
      <Press
        label={carName(v)}
        selected={on}
        buzz={false}
        onPress={() => {
          haptic.pick();
          onPick();
        }}
      >
        <View style={{ padding: space.l, paddingBottom: space.s }}>
        {pic ? <CarPictureView car={v} width="100%" style={{ alignSelf: "center", maxWidth: 320, marginBottom: space.m }} /> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
          {pic ? null : <Badge icon={Car} at={40} />}
          <View style={{ flex: 1 }}>
            <T s="headline" numberOfLines={1}>
              {v.model}
            </T>
            <T s="footnote" c={color.text2} numberOfLines={1}>
              {[v.brand, v.variant, carFacts(v)].filter(Boolean).join(" · ")}
            </T>
          </View>
          <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? color.green : "transparent", borderWidth: on ? 0 : 1.5, borderColor: "rgba(255,255,255,0.4)" }}>{on ? <Check size={16} strokeWidth={3} color={color.text} /> : null}</View>
        </View>
        </View>
      </Press>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: space.l, paddingBottom: space.s }}>
          <Press label={v.plate ? `Number plate ${v.plate}. Change it` : "Add the number plate"} onPress={onPlate}>
            {v.plate ? (
              <View style={{ paddingHorizontal: space.m, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", backgroundColor: "rgba(255,255,255,0.06)" }}>
                <T s="subhead" style={{ fontFamily: "Poppins_600SemiBold", letterSpacing: 1.5 }}>
                  {v.plate}
                </T>
              </View>
            ) : (
              <T s="subhead" c={color.greenText} style={{ paddingVertical: 4 }}>
                Add number plate
              </T>
            )}
          </Press>
          <View style={{ flex: 1 }} />
          <Press label={`Remove ${carName(v)}`} onPress={onRemove}>
            <View style={{ width: size.tap, height: size.tap, alignItems: "flex-end", justifyContent: "center" }}>
              <Trash2 size={18} strokeWidth={1.75} color={color.text3} />
            </View>
          </Press>
      </View>
    </View>
  );
}

export default gated(Vehicles);
