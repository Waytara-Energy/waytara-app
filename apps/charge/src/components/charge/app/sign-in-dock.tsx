"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { phoneText } from "@/lib/charge/phone";
import { firebaseOn, usePhoneOtp } from "./use-phone-otp";

// The sign-in at the bottom of the QR screen: the phone number with a round send button; once the code is sent the dock alone slides left to
// the 6-digit code, which signs in by itself when the last digit is typed (or when the phone fills it in from the SMS).

/** variant "page": the sign-in page's own card (bigger, the button under the number); "dock": the compact one on the QR screen */
export function SignInDock({
  onDone,
  title = "Sign in to charge",
  note,
  className,
  variant = "dock",
}: {
  onDone: () => void;
  title?: string;
  note?: string;
  className?: string;
  variant?: "dock" | "page";
}) {
  const big = variant === "page";
  const holder = React.useRef<HTMLDivElement>(null);
  const otp = usePhoneOtp(onDone, holder);
  const [code, setCode] = React.useState("");
  const codeRef = React.useRef<HTMLInputElement>(null);
  const box = React.useRef<HTMLDivElement>(null);
  const [resendIn, setResendIn] = React.useState(0);
  const [codeFocus, setCodeFocus] = React.useState(false);

  React.useEffect(() => {
    if (otp.step !== "code") return;
    // without preventScroll the browser scrolls the sliding track to the input and the boxes end up off to the left
    const t = setTimeout(() => {
      codeRef.current?.focus({ preventScroll: true });
      if (box.current) box.current.scrollLeft = 0;
    }, 320);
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
    <div
      ref={box}
      onScroll={(e) => {
        e.currentTarget.scrollLeft = 0;
      }}
      className={cn("shrink-0 overflow-hidden bg-white dark:bg-zinc-900", big ? "rounded-[32px]" : "rounded-[28px]", className)}
    >
      <div className={cn("flex w-[200%] transition-transform duration-300 ease-out", onCodeStep && "-translate-x-1/2")}>
        {/* the phone number */}
        <form onSubmit={send} className={cn("w-1/2", big ? "p-6" : "p-4")} aria-hidden={onCodeStep} inert={onCodeStep}>
          <p className={big ? "text-[26px] font-semibold leading-tight tracking-tight" : "px-1 text-sm font-medium"}>{title}</p>
          <p className={big ? "mt-1.5 text-[15px] leading-snug text-zinc-500 dark:text-zinc-400" : "px-1 text-xs text-zinc-500 dark:text-zinc-400"}>
            {note ?? "We send a code by SMS. You stay signed in for 90 days."}
          </p>
          <div className={cn("flex gap-2", big ? "mt-6 flex-col gap-3" : "mt-3 items-center")}>
            <label
              className={cn(
                "flex min-w-0 items-center bg-zinc-100 dark:bg-zinc-800",
                big ? "h-16 w-full flex-none gap-3 rounded-2xl px-5 ring-zinc-900 transition focus-within:bg-white focus-within:ring-2 dark:ring-white dark:focus-within:bg-zinc-900" : "h-14 flex-1 gap-2 rounded-full pl-5 pr-3",
              )}
            >
              <span className={big ? "text-lg font-medium text-zinc-500" : "text-[15px] text-zinc-500"}>+91</span>
              {big ? <span className="h-6 w-px bg-zinc-300 dark:bg-zinc-700" aria-hidden /> : null}
              <input
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="Mobile number"
                aria-label="Mobile number"
                value={otp.phone}
                readOnly={otp.busy}
                maxLength={16}
                onChange={(e) => otp.setPhone(e.target.value)}
                className={cn("h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-zinc-400", big ? "text-xl font-medium tracking-wider placeholder:font-normal placeholder:tracking-normal" : "text-[17px] tracking-wide")}
              />
            </label>
            {big ? (
              <button
                type="submit"
                disabled={otp.busy}
                className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 text-base font-semibold text-white transition active:scale-[0.99] disabled:opacity-60 dark:bg-white dark:text-zinc-900"
              >
                {otp.busy && !onCodeStep ? <Loader2 className="size-5 animate-spin" /> : null}
                {otp.busy && !onCodeStep ? "Sending the code…" : "Get the code"}
              </button>
            ) : (
              <button
                type="submit"
                disabled={otp.busy}
                aria-label="Send code"
                className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white transition active:scale-95 disabled:opacity-60 dark:bg-white dark:text-zinc-900"
              >
                {otp.busy && !onCodeStep ? <Loader2 className="size-5 animate-spin" /> : <ArrowRight className="size-5" />}
              </button>
            )}
          </div>
          {!onCodeStep && otp.error ? (
            <p className="mt-2 px-1 text-sm text-red-600" role="alert">
              {otp.error}
            </p>
          ) : null}
          {firebaseOn ? (
            // Google's floating reCAPTCHA badge is hidden (globals.css), so its notice is shown here as Google asks
            <p className={cn("leading-snug text-zinc-400", big ? "mt-4 text-center text-[11px]" : "mt-2 px-1 text-[10px]")}>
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
        <div className={cn("w-1/2", big ? "p-6" : "p-4")} aria-hidden={!onCodeStep} inert={!onCodeStep}>
          <div className={cn("flex items-center", big ? "gap-3" : "gap-2")}>
            <button
              type="button"
              onClick={() => {
                otp.back();
                setCode("");
              }}
              aria-label="Change number"
              className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800", big ? "size-11" : "size-9")}
            >
              <ArrowLeft className={big ? "size-5" : "size-4"} />
            </button>
            <div className="min-w-0">
              <p className={big ? "text-[26px] font-semibold leading-tight tracking-tight" : "text-sm font-medium"}>Enter the code</p>
              <p className={cn("truncate text-zinc-500 dark:text-zinc-400", big ? "mt-0.5 text-[15px]" : "text-xs")}>Sent to {otp.number ? phoneText(otp.number) : otp.phone}</p>
            </div>
          </div>
          <label className={cn("relative block", big ? "mt-6" : "mt-3")}>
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
            <span className={cn("grid grid-cols-6", big ? "gap-2.5" : "gap-2")} aria-hidden>
              {Array.from({ length: 6 }, (_, i) => {
                const here = i === code.length && !otp.busy;
                return (
                  <span
                    key={i}
                    className={cn(
                      "flex items-center justify-center rounded-2xl bg-zinc-100 font-semibold tabular-nums transition dark:bg-zinc-800",
                      big ? "h-16 text-2xl" : "h-14 text-xl",
                      here && codeFocus && "bg-white ring-2 ring-zinc-900 dark:bg-zinc-900 dark:ring-white",
                    )}
                  >
                    {code[i] ?? (here && codeFocus ? <span className="h-6 w-0.5 animate-pulse rounded-full bg-zinc-900 dark:bg-white" /> : "")}
                  </span>
                );
              })}
            </span>
          </label>
          <div className={cn("flex min-h-5 items-center justify-between px-1", big ? "mt-4 text-sm" : "mt-2 text-xs")}>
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
          {big ? (
            // it signs in by itself on the sixth digit; the button is for a code pasted or typed slowly
            <button
              type="button"
              disabled={otp.busy || code.length < 6}
              onClick={() => void otp.verify(code)}
              className="mt-5 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 text-base font-semibold text-white transition active:scale-[0.99] disabled:opacity-40 dark:bg-white dark:text-zinc-900"
            >
              {otp.busy ? <Loader2 className="size-5 animate-spin" /> : null}
              {otp.busy ? "Signing you in…" : "Verify and sign in"}
            </button>
          ) : null}
        </div>
      </div>
      <div ref={holder} />
    </div>
  );
}
