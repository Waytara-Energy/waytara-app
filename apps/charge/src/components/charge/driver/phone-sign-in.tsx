"use client";

import * as React from "react";
import { Loader2, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { call } from "./shared";

// Phone number + OTP. Firebase Phone Auth sends the SMS and checks the code (with Google's reCAPTCHA, invisible for most people); WayTara then
// checks Firebase's token on the server and keeps the phone signed in for 90 days. Without Firebase settings, a local test code works
// (CHARGE_DEV_OTP, never in production).

const FIREBASE = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
const firebaseOn = Boolean(FIREBASE.apiKey && FIREBASE.authDomain && FIREBASE.projectId);

type Confirm = { confirm: (code: string) => Promise<{ user: { getIdToken: () => Promise<string> } }> };

/** "98765 43210" or "+91 98765 43210" → "+919876543210" (Indian numbers; another country with its + code). */
export function e164(raw: string): string | null {
  const t = raw.replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(t)) return t;
  const d = t.replace(/^0+/, "");
  if (/^[6-9]\d{9}$/.test(d)) return `+91${d}`;
  if (/^91[6-9]\d{9}$/.test(d)) return `+${d}`;
  return null;
}

export function PhoneSignIn({ onDone, intro }: { onDone: () => void; intro?: string }) {
  const [phone, setPhone] = React.useState("");
  const [code, setCode] = React.useState("");
  const [step, setStep] = React.useState<"phone" | "code">("phone");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const confirmRef = React.useRef<Confirm | null>(null);
  const verifierRef = React.useRef<{ clear: () => void } | null>(null);
  const holder = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => () => verifierRef.current?.clear(), []);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    const number = e164(phone);
    if (!number) return setError("Enter your 10-digit mobile number.");
    setError(null);
    if (!firebaseOn) {
      setStep("code");
      return;
    }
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
              : "The code could not be sent. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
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
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not sign you in.");
    onDone();
  }

  return (
    <section className="mt-6 rounded-2xl border border-theme-border bg-theme-surface p-5">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
          {step === "phone" ? <Smartphone className="size-5" /> : <ShieldCheck className="size-5" />}
        </span>
        <div>
          <h2 className="font-semibold text-theme-primary">{step === "phone" ? "Sign in with your phone" : "Enter the code"}</h2>
          <p className="text-sm text-theme-secondary">
            {step === "phone" ? (intro ?? "We send a code by SMS. This phone stays signed in for 90 days.") : `Sent by SMS to ${e164(phone)}.`}
          </p>
        </div>
      </div>
      {step === "phone" ? (
        <form onSubmit={sendCode} className="mt-5 space-y-3">
          <Label htmlFor="drv-phone">Mobile number</Label>
          <div className="flex gap-2">
            <span className="inline-flex h-12 items-center rounded-md border border-theme-border px-3 text-theme-secondary">+91</span>
            <Input id="drv-phone" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-12 text-lg" />
          </div>
          <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            Send code
          </Button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-5 space-y-3">
          <Label htmlFor="drv-code">6-digit code</Label>
          <Input
            id="drv-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            className="h-12 text-center text-2xl tracking-[0.5em]"
            autoFocus
          />
          <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            Verify and continue
          </Button>
          <button
            type="button"
            className="w-full text-center text-sm text-theme-muted underline-offset-4 hover:underline"
            onClick={() => {
              setStep("phone");
              setCode("");
              setError(null);
            }}
          >
            Change number or send again
          </button>
        </form>
      )}
      {error ? <p className="mt-3 text-sm text-red-600" role="alert">{error}</p> : null}
      {!firebaseOn && step === "code" ? <p className="mt-3 text-xs text-theme-muted">Test mode: SMS is not set up here; use the local test code.</p> : null}
      <div ref={holder} />
    </section>
  );
}
