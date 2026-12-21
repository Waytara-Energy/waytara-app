import * as Secure from "expo-secure-store";

// Small things that stay on this phone: favourites, the car chosen last, what was explained already, the app lock. The phone's secure storage
// keeps them (Android: encrypted with a key from the phone's Keystore; iPhone: the Keychain), so only this app can read them. Same names as
// keep.ts, which the website uses.

const KEY = "wt-app-";
export function kept<T>(name: string, none: T): T {
  try {
    const v = Secure.getItem(KEY + name);
    return v === null ? none : (JSON.parse(v) as T);
  } catch {
    return none;
  }
}
export function keep(name: string, value: unknown) {
  try {
    Secure.setItem(KEY + name, JSON.stringify(value));
  } catch {
    // not kept this time: the next change tries again
  }
}
