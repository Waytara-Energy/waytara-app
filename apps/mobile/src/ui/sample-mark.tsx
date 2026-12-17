import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { View } from "react-native";
import { useSample } from "@/data/live/sample";
import { useStore } from "@/data/store";
import { Press } from "./buttons";
import { T } from "./text";
import { color } from "./tokens";

/** While the website shows sample data, every page says so; pressing it opens the choice. */
export function SampleMark() {
  const s = useStore();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const { on } = useSample(s.signedIn);
  if (!on) return null;
  return (
    <View style={{ position: "absolute", top: inset.top, left: 0, right: 0, alignItems: "center", pointerEvents: "box-none" }}>
      <Press label="Sample data is on. Change it" onPress={() => router.push("/samples")} slop={10}>
        <View style={{ backgroundColor: color.amber, paddingHorizontal: 10, borderBottomLeftRadius: 10, borderBottomRightRadius: 10 }}>
          <T s="caption" c="#1A1200" maxFontSizeMultiplier={1}>
            Sample data
          </T>
        </View>
      </Press>
    </View>
  );
}
