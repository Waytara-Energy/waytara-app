import * as React from "react";
import { Image, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { kept, keep } from "@/data/live/keep";
import { dropPicture, keepPicture } from "./avatar-file";
import { choose, say } from "./say";
import { T } from "./text";
import { color } from "./tokens";

const NAME = "profile-picture";
const listeners = new Set<(uri: string | null) => void>();

/** The driver's own picture, kept on this phone (it is not sent to WayTara). */
export function usePicture() {
  const [uri, setUri] = React.useState<string | null>(() => kept<string | null>(NAME, null));
  React.useEffect(() => {
    listeners.add(setUri);
    return () => void listeners.delete(setUri);
  }, []);
  const set = (to: string | null) => {
    dropPicture(kept<string | null>(NAME, null));
    keep(NAME, to);
    listeners.forEach((l) => l(to));
  };
  const pick = async (from: "camera" | "library") => {
    // the phone's own photo picker needs no permission; only the camera does
    if (from === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return say("The camera is off for WayTara", "Turn it on in your phone's settings, under Apps, WayTara.");
    const open = from === "camera" ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const r = await open({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.5, base64: false });
    if (r.canceled || !r.assets[0]) return;
    set(await keepPicture(r.assets[0].uri));
  };
  const change = () =>
    choose("Profile picture", [
      { text: "Choose from photos", run: () => void pick("library") },
      { text: "Take a photo", run: () => void pick("camera") },
      ...(uri ? [{ text: "Remove picture", run: () => set(null) }] : []),
    ]);
  return { uri, change };
}

/** The round picture, or the first letter of the name on green. */
export function Avatar({ uri, name, at = 60 }: { uri: string | null; name: string; at?: number }) {
  return (
    <View style={{ width: at, height: at, borderRadius: at / 2, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: color.green }}>
      {uri ? (
        <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width: at, height: at }} />
      ) : (
        <T s="title2" c={color.onGreen} maxFontSizeMultiplier={1}>
          {(name.trim()[0] ?? "W").toUpperCase()}
        </T>
      )}
    </View>
  );
}
