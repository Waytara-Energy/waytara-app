import type { SupabaseClient } from "@supabase/supabase-js";

// The website (and the tests): the browser keeps the sign-in (Supabase's default) and renews it by itself. The phone app uses storage.native.ts.
export const ON_PHONE = false;
export const signInStorage = undefined;
export function whileOpen(_client: SupabaseClient) {}
