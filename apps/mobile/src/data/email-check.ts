import { LIVE, SERVER } from "./live/on";
import { SAMPLE_CODE } from "./sample";

// Proving an e-mail address is the driver's: WayTara's Supabase sends a 6-digit code to it, and the address counts once the code is typed.
// Without the server (sample data) the sample code works.

let sampleChecked: string | null = null;

/** The address that is proved, or null. */
export async function checkedEmail(): Promise<string | null> {
  if (!SERVER) return sampleChecked;
  const { server } = await import("./server/client");
  const { data } = await server().auth.getUser();
  const u = data.user;
  return u?.email && u.email_confirmed_at ? u.email.toLowerCase() : null;
}

/** Sends the code to this address; what went wrong, or null. */
export async function sendEmailCode(email: string): Promise<string | null> {
  if (!SERVER) return LIVE ? "E-mail codes work only in the app." : null;
  const { server } = await import("./server/client");
  const { error } = await server().auth.updateUser({ email: email.trim().toLowerCase() });
  if (!error) return null;
  if (error.status === 429) return "A code was sent a moment ago. Wait a minute, then ask for a new one.";
  if (/already|registered|exists/i.test(error.message)) return "This e-mail is already used by another account.";
  if (/smtp|mail|disabled|provider/i.test(error.message)) return "E-mail codes cannot be sent yet. Please try again later.";
  return "The code could not be sent. Check the address and try again.";
}

/** Checks the code that came by e-mail; what went wrong, or null. */
export async function checkEmailCode(email: string, code: string): Promise<string | null> {
  const to = email.trim().toLowerCase();
  if (!SERVER) {
    if (code !== SAMPLE_CODE) return "That code is not right. Check the e-mail and try again.";
    sampleChecked = to;
    return null;
  }
  const { server } = await import("./server/client");
  const { error } = await server().auth.verifyOtp({ email: to, token: code, type: "email_change" });
  if (!error) return null;
  return /expired|invalid/i.test(error.message) ? "That code is not right, or it is too old. Check it, or send a new one." : "The code could not be checked. Try again.";
}
