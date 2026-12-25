import { call, errorOf } from "./api";
import { SERVER } from "./on";

// Signing in with a phone number. Firebase sends the SMS and checks the code (with Google's reCAPTCHA, which most people never see); WayTara's
// server then checks what Firebase says and keeps the browser signed in. Without Firebase settings the server's local test code works; it has
// none in production.

const FIREBASE = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};
const on = Boolean(FIREBASE.apiKey && FIREBASE.authDomain && FIREBASE.projectId);

const SAYS: Record<string, string> = {
  "auth/too-many-requests": "Too many tries from this phone. Wait a while and try again.",
  "auth/invalid-phone-number": "That number does not look right.",
  "auth/quota-exceeded": "Codes cannot be sent right now. Try again later.",
  "auth/billing-not-enabled": "SMS codes are not switched on yet. Use a test number for now.",
  "auth/network-request-failed": "No internet. Check your connection and try again.",
  "auth/code-expired": "The code is too old. Send a new one.",
  "auth/invalid-verification-code": "That code is not right. Check the SMS and try again.",
};
const said = (e: unknown, other: string) => SAYS[(e as { code?: string }).code ?? ""] ?? other;

let sent: { confirm: (code: string) => Promise<{ user: { getIdToken: () => Promise<string> } }> } | null = null;
let robot: { clear: () => void } | null = null;

/** On WayTara's own Supabase: it sends the code itself (for now only to test numbers, which have a fixed code) and keeps the sign-in. */
async function serverSms(phone: string): Promise<string | null> {
  const { server } = await import("../server/client");
  const { error } = await server().auth.signInWithOtp({ phone: `+91${phone}`, options: { shouldCreateUser: true } });
  if (!error) return null;
  if (/signup|not allowed/i.test(error.message)) return "This number cannot sign in yet. For now only test numbers can.";
  if (error.status === 429) {
    // one code a minute for each number: the server says how long is left
    const wait = /after (\d+) second/.exec(error.message)?.[1];
    return wait ? `A code was sent to this number a moment ago. Ask for a new one in ${wait} seconds.` : "Too many tries from this phone. Wait a while and try again.";
  }
  return "The code could not be sent. Try again.";
}
async function serverSignIn(phone: string, code: string): Promise<string | null> {
  const { server } = await import("../server/client");
  const { error } = await server().auth.verifyOtp({ phone: `+91${phone}`, token: code, type: "sms" });
  if (!error) {
    const { claimPhone } = await import("../server/one-phone");
    await claimPhone();
    return null;
  }
  return /expired|invalid/i.test(error.message) ? "That code is not right, or it is too old. Check it, or send a new one." : "You could not be signed in. Try again.";
}

/** Sends the SMS to these ten digits; what went wrong, or null. */
export async function sendSms(phone: string): Promise<string | null> {
  if (SERVER) return serverSms(phone);
  sent = null;
  if (!on) return null;
  try {
    const [{ getApps, initializeApp }, auth] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
    const a = auth.getAuth(getApps()[0] ?? initializeApp(FIREBASE));
    a.languageCode = "en";
    robot?.clear();
    document.getElementById("robot")?.remove();
    const place = document.createElement("div");
    place.id = "robot";
    document.body.appendChild(place);
    const check = new auth.RecaptchaVerifier(a, place, { size: "invisible" });
    robot = check;
    sent = await auth.signInWithPhoneNumber(a, `+91${phone}`, check);
    return null;
  } catch (e) {
    return said(e, "The code could not be sent. Try again.");
  }
}

/** Checks the code and signs in on WayTara's server; what went wrong, or null. */
export async function signIn(phone: string, code: string): Promise<string | null> {
  if (SERVER) return serverSignIn(phone, code);
  let proof: Record<string, string> = { phone: `+91${phone}`, devCode: code };
  if (on) {
    if (!sent) return "Send a new code first.";
    try {
      proof = { idToken: await (await sent.confirm(code)).user.getIdToken() };
    } catch (e) {
      return said(e, "That code is not right. Check the SMS and try again.");
    }
  }
  const r = await call("sign-in", proof);
  return r.ok ? null : errorOf(r, "You could not be signed in. Try again.");
}

/** Changing the signed-in number: Supabase sends a code to the new number; the old one stays on the account until the code is typed.
 *  What went wrong, or null. Until SMS goes live only numbers with a test code get one. */
export async function sendPhoneChange(phone: string): Promise<string | null> {
  if (!SERVER) return null;
  const { server } = await import("../server/client");
  const { error } = await server().auth.updateUser({ phone: `+91${phone}` });
  if (!error) return null;
  if (/already|registered|exists/i.test(error.message)) return "This number is already used by another account.";
  if (error.status === 429) {
    const wait = /after (\d+) second/.exec(error.message)?.[1];
    return wait ? `A code was sent a moment ago. Ask again in ${wait} seconds.` : "Too many tries. Wait a while and try again.";
  }
  return "The code could not be sent. Try again.";
}
export async function checkPhoneChange(phone: string, code: string): Promise<string | null> {
  if (!SERVER) return null;
  const { server } = await import("../server/client");
  const { error } = await server().auth.verifyOtp({ phone: `+91${phone}`, token: code, type: "phone_change" });
  if (!error) return null;
  return /expired|invalid/i.test(error.message) ? "That code is not right, or it is too old." : "The number could not be changed. Try again.";
}
