import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "@/data/store";
import { VehicleStep } from "@/screens/vehicle";
import { Circle } from "@/ui/buttons";
import { color, margin, radius } from "@/ui/tokens";

/** Changing the vehicle later: the same list as at the start, in a page of its own. */
export default function VehiclePage() {
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const { car, setCar } = useStore();
  const [picked, setPicked] = React.useState(car);
  return (
    <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: Math.max(inset.top, margin), paddingHorizontal: margin, paddingBottom: Math.max(inset.bottom, margin), gap: margin }}>
      <Circle icon={ArrowLeft} label="Back" onPress={() => router.back()} inCard />
      <View style={{ flex: 1, borderRadius: radius.card, borderCurve: "continuous", overflow: "hidden", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <VehicleStep
          picked={picked}
          onPick={setPicked}
          onNext={(v) => {
            setCar(v);
            router.back();
          }}
        />
      </View>
    </View>
  );
}
