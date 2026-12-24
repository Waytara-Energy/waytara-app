import { View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "@/data/store";
import { VehicleStep } from "@/screens/vehicle";
import { goBack } from "@/ui/back";
import { gated } from "@/ui/gate";
import { useSave } from "@/ui/save";
import { color, margin, radius, widest } from "@/ui/tokens";

/** Adding one more vehicle: the same list as at the start, in a page of its own. */
function AddVehicle() {
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const { addCar } = useStore();
  const [, save] = useSave();
  return (
    <View style={{ flex: 1, width: "100%", maxWidth: widest.page, alignSelf: "center", paddingTop: Math.max(inset.top, margin), paddingHorizontal: margin, paddingBottom: Math.max(inset.bottom, margin), gap: margin }}>
      <View style={{ flex: 1, borderRadius: radius.card, borderCurve: "continuous", overflow: "hidden", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <VehicleStep
          title="Add a vehicle"
          action="Add"
          onBack={() => goBack(router, "/vehicles")}
          onNext={(v) =>
            void save(
              () => addCar(v),
              () => goBack(router, "/vehicles"),
            )
          }
        />
      </View>
    </View>
  );
}

export default gated(AddVehicle);
