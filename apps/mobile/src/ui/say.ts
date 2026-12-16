import { Alert, Platform } from "react-native";

/** The phone's own message box. */
export function say(title: string, text?: string) {
  if (Platform.OS === "web") window.alert(text ? `${title}\n${text}` : title);
  else Alert.alert(title, text);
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
