import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

// Short vibrations that say the same as the screen does; none in a browser.
const on = Platform.OS !== "web";
export const haptic = {
  tap: () => void (on && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  pick: () => void (on && Haptics.selectionAsync()),
  good: () => void (on && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  bad: () => void (on && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
