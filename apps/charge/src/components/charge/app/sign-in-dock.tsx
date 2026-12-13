"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { phoneText } from "@/lib/charge/phone";
import { firebaseOn, usePhoneOtp } from "./use-phone-otp";

// The sign-in at the bottom of the QR screen: the phone number with a round send button; once the code is sent the dock alone slides left to
// the 6-digit code, which signs in by itself when the last digit is typed (or when the phone fills it in from the SMS).

export function SignInDock({ onDone, title = "Sign in to charge", className }: { onDone: () => void; title?: string; className?: string }) {
  const holder = React.useRef<HTMLDivElement>(null);
  const otp = usePhoneOtp(onDone, holder);
  const [code, setCode] = React.useState("");
  const codeRef = React.useRef<HTMLInputElement>(null);
  const [resendIn, setResendIn] = React.useState(0);
  const [codeFocus, setCodeFocus] = React.useState(false);

  React.useEffect(() => {
    if (otp.step !== "code") return;
    const t = setTimeout(() => codeRef.current?.focus(), 320);
    return () => clearTimeout(t);
  }, [otp.step]);

  React.useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setCode("");
    await otp.send();
    setResendIn(30);
  }

  function onCode(v: string) {
    const digits = v.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    if (digits.length === 6) void otp.verify(digits);
  }

  const onCodeStep = otp.step === "code";
  return (
    <div className={cn("shrink-0 overflow-hidden rounded-[28px] bg-white dark:bg-zinc-900", className)}>
      <div className={cn("flex w-[200%] transition-transform duration-300 ease-out", onCodeStep && "-translate-x-1/2")}>
        {/* the phone number */}
        <form onSubmit={send} className="w-1/2 p-4" aria-hidden={onCodeStep} inert={onCodeStep}>
          <p className="px-1 text-sm font-medium">{title}</p>
          <p className="px-1 text-xs text-zinc-500 dark:text-zinc-400">We send a code by SMS. You stay signed in for 90 days.</p>
          <div className="mt-3 flex items-center gap-2">
            <label className="flex h-14 min-w-0 flex-1 items-center gap-2 rounded-full bg-zinc-100 pl-5 pr-3 dark:bg-zinc-800">
              <span className="text-[15px] text-zinc-500">+91</span>
              <input
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="Mobile number"
                aria-label="Mobile number"
                value={otp.phone}
                readOnly={otp.busy}
                maxLength={16}
                onChange={(e) => otp.setPhone(e.target.value)}
                className="h-full min-w-0 flex-1 bg-transparent text-[17px] tracking-wide outline-none placeholder:text-zinc-400"
              />
            </label>
            <button
              type="submit"
              disabled={otp.busy}
              aria-label="Send code"
              className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white transition active:scale-95 disabled:opacity-60 dark:bg-white dark:text-zinc-900"
            >
              {otp.busy && !onCodeStep ? <Loader2 className="size-5 animate-spin" /> : <ArrowRight className="size-5" />}
            </button>
          </div>
          {!onCodeStep && otp.error ? (
            <p className="mt-2 px-1 text-sm text-red-600" role="alert">
              {otp.error}
            </p>
          ) : null}
          {firebaseOn ? (
            // Google's floating reCAPTCHA badge is hidden (globals.css), so its notice is shown here as Google asks
            <p className="mt-2 px-1 text-[10px] leading-snug text-zinc-400">
              Protected by reCAPTCHA: Google&apos;s{" "}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" className="underline">
                Privacy Policy
              </a>{" "}
              and{" "}
              <a href="https://policies.google.com/terms" target="_blank" rel="noreferrer" className="underline">
                Terms
              </a>{" "}
              apply.
            </p>
          ) : null}
        </form>

        {/* the code */}
        <div className="w-1/2 p-4" aria-hidden={!onCodeStep} inert={!onCodeStep}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                otp.back();
                setCode("");
              }}
              aria-label="Change number"
              className="inline-flex size-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800"
            >
              <ArrowLeft className="size-4" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-medium">Enter the code</p>
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">Sent to {otp.number ? phoneText(otp.number) : otp.phone}</p>
            </div>
          </div>
          <label className="relative mt-3 block">
            <span className="sr-only">6-digit code</span>
            <input
              ref={codeRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => onCode(e.target.value)}
              onFocus={() => setCodeFocus(true)}
              onBlur={() => setCodeFocus(false)}
              disabled={otp.busy}
              // the phone's own cursor would sit at the left of the first box: hidden, the boxes draw their own
              className="absolute inset-0 z-10 h-full w-full cursor-text select-none bg-transparent text-base text-transparent caret-transparent opacity-0 outline-none"
            />
            <span className="grid grid-cols-6 gap-2" aria-hidden>
              {Array.from({ length: 6 }, (_, i) => {
                const here = i === code.length && !otp.busy;
                return (
                  <span
                    key={i}
                    className={cn(
                      "flex h-14 items-center justify-center rounded-2xl bg-zinc-100 text-xl font-semibold tabular-nums transition dark:bg-zinc-800",
                      here && codeFocus && "bg-white ring-2 ring-zinc-900 dark:bg-zinc-900 dark:ring-white",
                    )}
                  >
                    {code[i] ?? (here && codeFocus ? <span className="h-6 w-0.5 animate-pulse rounded-full bg-zinc-900 dark:bg-white" /> : "")}
                  </span>
                );
              })}
            </span>
          </label>
          <div className="mt-2 flex min-h-5 items-center justify-between px-1 text-xs">
            {otp.busy ? (
              <span className="inline-flex items-center gap-1.5 text-zinc-500">
                <Loader2 className="size-3.5 animate-spin" /> Checking…
              </span>
            ) : otp.error && onCodeStep ? (
              <span className="text-red-600" role="alert">
                {otp.error}
              </span>
            ) : (
              <span className="text-zinc-500">{firebaseOn ? "It fills in by itself on most phones." : "Test mode: use the local test code."}</span>
            )}
            <button type="button" disabled={resendIn > 0 || otp.busy} onClick={() => void send()} className="font-medium text-zinc-900 disabled:text-zinc-400 dark:text-zinc-100">
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend"}
            </button>
          </div>
        </div>
      </div>
      <div ref={holder} />
    </div>
  );
}
