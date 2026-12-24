import { Platform } from "react-native";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { server } from "./client";
import { ON_PHONE } from "./storage";

// One phone at a time (the website is not counted): after a sign-in on a phone, the server ends the sign-in of the phone used before. That
// phone finds out the next time it asks the server, at the latest when it opens again.

/** This phone becomes the account's phone. Not on the website. */
export async function claimPhone(): Promise<void> {
  if (!ON_PHONE) return;
  const c = Platform.constants as { Brand?: string; Model?: string };
  const name = Platform.OS === "ios" ? "iPhone" : [c.Brand, c.Model].filter(Boolean).join(" ") || "Android phone";
  await server().rpc("claim_phone", { p_name: name }).then(
    () => undefined,
    () => undefined,
  );
}

/** Does this phone's sign-in still count on the server? false: it was ended (signed in on another phone) and is forgotten here too; null: no
 * answer (no internet), so nothing changes. */
export async function stillSignedIn(): Promise<boolean | null> {
  const c = server();
  const { data, error: renew } = await c.auth.getSession();
  // a sign-in that could not be renewed for want of internet is no answer, not a sign-out
  if (!data.session) return renew && isAuthRetryableFetchError(renew) ? null : false;
  const { error } = await c.auth.getUser();
  if (!error) return true;
  if (error.name === "AuthSessionMissingError" || error.status === 401 || error.status === 403) {
    await c.auth.signOut({ scope: "local" });
    return false;
  }
  return null;
}
