import { Alert, Platform } from "react-native";

/** The phone's own message box. */
export function say(title: string, text?: string) {
  if (Platform.OS === "web") window.alert(text ? `${title}\n${text}` : title);
  else Alert.alert(title, text);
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

export const later = (what: string) => say("Next to design", `${what} is not designed yet.`);
