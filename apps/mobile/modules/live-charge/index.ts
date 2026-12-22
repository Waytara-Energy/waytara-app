import { requireOptionalNativeModule } from "expo";
import type { LiveText } from "../../src/data/live-text";

// The Android part (android/…/LiveChargeModule.kt). Missing on the web, on the iPhone (its Live Activity comes later) and in Expo Go:
// then every call does nothing.
interface Native {
  show(title: string, text: string, chip: string, progress: number, car: string): void;
  clear(): void;
  canPromote(): boolean;
}
const native = requireOptionalNativeModule<Native>("LiveCharge");

export const liveCard = {
  /** car: the picture's key (data/car-pictures.ts), drawn on the right and riding on the bar; "" for none */
  show: (t: LiveText, car = "") => native?.show(t.title, t.text, t.chip, t.progress, car),
  clear: () => native?.clear(),
  /** Android 16+: the person allows it to show as a Live Update (status bar chip) */
  canPromote: () => native?.canPromote() ?? false,
};
