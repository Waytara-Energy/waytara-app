import * as React from "react";
import { Platform } from "react-native";
import * as Local from "expo-local-authentication";

// Face ID, Touch ID, a fingerprint or the phone's code: the phone checks it and only says yes or no. Expo Go has no right to use Face ID, so
// there the iPhone asks for its code; our own build uses Face ID.

/** What this phone calls it. */
export function useUnlockName() {
  const [name, setName] = React.useState(Platform.OS === "android" ? "fingerprint" : "Face ID");
  React.useEffect(() => {
    if (Platform.OS === "web") return;
    void Local.supportedAuthenticationTypesAsync().then((t) => {
      const face = t.includes(Local.AuthenticationType.FACIAL_RECOGNITION);
      const finger = t.includes(Local.AuthenticationType.FINGERPRINT);
      setName(Platform.OS === "ios" ? (face ? "Face ID" : finger ? "Touch ID" : "passcode") : finger ? "fingerprint" : face ? "face" : "screen lock");
    });
  }, []);
  return name;
}

/** What the app lock asks for, in the words of this phone. `name`: from useUnlockName. */
export const lockText = (name: string) => (Platform.OS === "ios" ? (name === "passcode" ? "Your iPhone passcode, like UPI apps" : `${name} or passcode, like UPI apps`) : "Fingerprint, face or phone PIN, like UPI apps");

/** Is it the owner of the phone? "none": the phone has no lock at all, so it cannot tell. */
export async function unlock(why: string): Promise<"yes" | "no" | "none"> {
  // design only: a browser says yes after a moment
  if (Platform.OS === "web") return new Promise((r) => setTimeout(() => r("yes"), 900));
  try {
    if ((await Local.getEnrolledLevelAsync()) === Local.SecurityLevel.NONE) return "none";
    return (await Local.authenticateAsync({ promptMessage: why, cancelLabel: "Cancel" })).success ? "yes" : "no";
  } catch {
    return "no";
  }
}
