import { AppState } from "react-native";
import * as Secure from "expo-secure-store";
import type { SupabaseClient } from "@supabase/supabase-js";

// Where the sign-in is kept on the phone: its secure storage (Android Keystore, iPhone Keychain), so it stays after the app is closed and only
// this app can read it. A sign-in is larger than one value there may be, so it is kept in parts: "<key>.n" says how many.

export const ON_PHONE = true;
const PART = 1800;
const count = async (key: string) => Number(await Secure.getItemAsync(`${key}.n`)) || 0;

export const signInStorage = {
  async getItem(key: string): Promise<string | null> {
    const n = await count(key);
    if (!n) return null;
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => Secure.getItemAsync(`${key}.${i}`)));
    return parts.some((p) => p === null) ? null : parts.join("");
  },
  async setItem(key: string, value: string): Promise<void> {
    const was = await count(key);
    const parts = Array.from({ length: Math.max(1, Math.ceil(value.length / PART)) }, (_, i) => value.slice(i * PART, (i + 1) * PART));
    for (const [i, p] of parts.entries()) await Secure.setItemAsync(`${key}.${i}`, p);
    await Secure.setItemAsync(`${key}.n`, String(parts.length));
    for (let i = parts.length; i < was; i++) await Secure.deleteItemAsync(`${key}.${i}`);
  },
  async removeItem(key: string): Promise<void> {
    const was = await count(key);
    await Secure.deleteItemAsync(`${key}.n`);
    for (let i = 0; i < was; i++) await Secure.deleteItemAsync(`${key}.${i}`);
  },
};

/** A phone app is not a browser tab: the sign-in is renewed while the app is open, and not in the background. */
export function whileOpen(client: SupabaseClient) {
  const now = (state: string) => (state === "active" ? client.auth.startAutoRefresh() : client.auth.stopAutoRefresh());
  void now(AppState.currentState ?? "active");
  AppState.addEventListener("change", (state) => void now(state));
}
