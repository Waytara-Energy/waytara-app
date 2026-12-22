import { Alert, Platform } from "react-native";
import { haptic } from "./haptics";

/** The phone's own message box. */
export function say(title: string, text?: string) {
  if (Platform.OS === "web") window.alert(text ? `${title}\n${text}` : title);
  else Alert.alert(title, text);
}

/** Waits for something to be saved: true, or it says what went wrong. Nothing is said when the driver called it off. */
export async function done(what: Promise<string | null>, title = "That did not work"): Promise<boolean> {
  const wrong = await what;
  if (wrong) {
    haptic.bad();
    say(title, wrong);
  }
  return wrong === null;
}

/** Says what is wrong, with a button that helps. */
export function offer(title: string, text: string, action: string, run: () => void) {
  if (Platform.OS === "web") window.alert(`${title}\n${text}`);
  else
    Alert.alert(title, text, [
      { text: "Not now", style: "cancel" },
      { text: action, onPress: run },
    ]);
}

/** Asks before something that cannot be taken back. */
export function sure(title: string, text: string, action: string, run: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n${text}`)) run();
  } else
    Alert.alert(title, text, [
      { text: "Cancel", style: "cancel" },
      { text: action, style: "destructive", onPress: run },
    ]);
}

/** Lets the driver choose one of a few ways (the phone's own message box, one button each). */
export function choose(title: string, ways: { text: string; run: () => void }[]) {
  if (Platform.OS === "web") return ways[0]?.run();
  Alert.alert(title, undefined, [...ways.map((w) => ({ text: w.text, onPress: w.run })), { text: "Cancel", style: "cancel" as const }]);
}
