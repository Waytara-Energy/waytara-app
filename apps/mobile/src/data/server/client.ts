import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { signInStorage, whileOpen } from "./storage";

// WayTara's own Supabase (supabase.waytaraenergy.com). The app talks to it directly with the public key: every row and every action is checked by
// the database itself (row rules and checked functions), so nothing here is secret. The sign-in is kept in the browser, or on the phone in its
// secure storage, until the person signs out (or signs in on another phone).

export const SERVER_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SERVER_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

let db: SupabaseClient | null = null;
export function server(): SupabaseClient {
  if (db) return db;
  db = createClient(SERVER_URL, SERVER_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "wt-server-auth", detectSessionInUrl: false, ...(signInStorage ? { storage: signInStorage } : {}) },
  });
  whileOpen(db);
  return db;
}
