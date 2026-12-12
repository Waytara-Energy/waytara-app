"use client";

import * as React from "react";
import { e164 } from "@/lib/charge/phone";
import { call } from "./api";

// Phone number + OTP. Firebase Phone Auth sends the SMS and checks the code (with Google's reCAPTCHA, invisible for most people); WayTara then
// checks Firebase's token on the server and keeps the phone signed in for 90 days. Without Firebase settings, a local test code works
// (CHARGE_DEV_OTP, never in production).

const FIREBASE = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
export const firebaseOn = Boolean(FIREBASE.apiKey && FIREBASE.authDomain && FIREBASE.projectId);

type Confirm = { confirm: (code: string) => Promise<{ user: { getIdToken: () => Promise<string> } }> };

/** `holder`: an empty element for the invisible reCAPTCHA (render <div ref={holder} /> next to the form). */
export function usePhoneOtp(onDone: () => void, holder: React.RefObject<HTMLDivElement | null>) {
  const [phone, setPhone] = React.useState("");
  const [step, setStep] = React.useState<"phone" | "code">("phone");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const confirmRef = React.useRef<Confirm | null>(null);
  const verifierRef = React.useRef<{ clear: () => void } | null>(null);

  React.useEffect(() => () => verifierRef.current?.clear(), []);

  const send = React.useCallback(async () => {
    const number = e164(phone);
    if (!number) return setError("Enter your 10-digit mobile number.");
    setError(null);
    if (!firebaseOn) return setStep("code");
    setBusy(true);
    try {
      const [{ initializeApp, getApps }, auth] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
      const app = getApps()[0] ?? initializeApp(FIREBASE);
      const a = auth.getAuth(app);
      a.languageCode = "en";
      verifierRef.current?.clear();
      const verifier = new auth.RecaptchaVerifier(a, holder.current!, { size: "invisible" });
      verifierRef.current = verifier;
      confirmRef.current = await auth.signInWithPhoneNumber(a, number, verifier);
      setStep("code");
    } catch (err) {
      const c = (err as { code?: string }).code ?? "";
      setError(
        c === "auth/too-many-requests"
          ? "Too many tries from this phone. Wait a while and try again."
          : c === "auth/invalid-phone-number"
            ? "That number does not look right."
            : c === "auth/quota-exceeded"
              ? "Codes cannot be sent right now. Try again later."
              : c === "auth/billing-not-enabled"
                ? "SMS codes are not switched on yet. Use a test number for now."
                : "The code could not be sent. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }, [phone, holder]);

  const verify = React.useCallback(
    async (code: string) => {
      if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code.");
      setBusy(true);
      setError(null);
      let body: Record<string, string>;
      if (firebaseOn) {
        try {
          const r = await confirmRef.current!.confirm(code);
          body = { idToken: await r.user.getIdToken() };
        } catch (err) {
          setBusy(false);
          const c = (err as { code?: string }).code ?? "";
          return setError(c === "auth/code-expired" ? "The code expired. Send a new one." : "That code is not right. Check the SMS and try again.");
        }
      } else {
        body = { phone: e164(phone)!, devCode: code };
      }
      const r = await call("/api/c/sign-in", body);
      if (!r.ok) {
        setBusy(false);
        return setError(r.data.error ?? "Could not sign you in.");
      }
      onDone();
    },
    [phone, onDone],
  );

  const back = React.useCallback(() => {
    setStep("phone");
    setError(null);
  }, []);

  return { phone, setPhone, step, busy, error, send, verify, back, number: e164(phone) };
}
