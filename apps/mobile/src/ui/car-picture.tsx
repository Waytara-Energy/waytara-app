import * as React from "react";
import { Image, View, type StyleProp, type ViewStyle } from "react-native";
import { carPicture } from "@/data/car-picture";

/** The person's car, from the pictures inside the app: shown at once (no fade, no internet). Nothing when there is no picture of it.
 * The box takes the width; the height follows from the car's shape once the width is known (the same on the phone and the web). */
export function CarPictureView({ car, width, style }: { car: { brand?: string; model?: string } | null | undefined; width: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const p = carPicture(car);
  const [w, setW] = React.useState(typeof width === "number" ? width : 0);
  if (!p) return null;
  return (
    <View style={[{ width }, style]} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      {w ? <Image source={p.src} fadeDuration={0} resizeMode="contain" accessibilityIgnoresInvertColors style={{ width: w, height: Math.round(w / p.ratio) }} /> : null}
    </View>
  );
}
