"use client";

import * as React from "react";
import { Loader2, X } from "lucide-react";
import { rupeeText } from "@waytara/charge/money";
import { call } from "./api";
import { loadCashfree } from "./cashfree-checkout";

// Pay by UPI (phase 4): the UPI apps as icons that open the app straight away (Cashfree's UPI intent links), or a QR code on a computer. When
// Cashfree has not switched UPI intent on for the account, it opens Cashfree's own checkout page instead (UPI, card, net banking).

export type UpiApps = { gpay: string | null; phonepe: string | null; paytm: string | null; bhim: string | null; any: string | null };

const APPS: { key: keyof UpiApps; name: string; mark: string; color: string }[] = [
  { key: "gpay", name: "Google Pay", mark: "G", color: "bg-white text-[#4285F4] ring-1 ring-zinc-200" },
  { key: "phonepe", name: "PhonePe", mark: "Pe", color: "bg-[#5f259f] text-white" },
  { key: "paytm", name: "Paytm", mark: "P", color: "bg-[#00baf2] text-white" },
  { key: "bhim", name: "BHIM", mark: "B", color: "bg-[#f47920] text-white" },
  { key: "any", name: "Other UPI", mark: "UPI", color: "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" },
];

const isPhone = () => typeof navigator !== "undefined" && /Android|iPhone|iPad/i.test(navigator.userAgent);

/**
 * Opens the payment: returns once an app or the checkout was opened (the caller then waits for the payment to come in), or the sheet was
 * closed. `session` is the Cashfree payment session of the order.
 */
export function UpiSheet({ session, mode, amount, onOpened, onClose }: { session: string; mode: "sandbox" | "production"; amount: number; onOpened: () => void; onClose: () => void }) {
  const [apps, setApps] = React.useState<UpiApps | null>(null);
  const [qr, setQr] = React.useState<string | null>(null);
  const [state, setState] = React.useState<"loading" | "apps" | "qr" | "checkout">("loading");

  const checkout = React.useCallback(async () => {
    setState("checkout");
    try {
      const Cashfree = await loadCashfree();
      onOpened();
      await Cashfree({ mode }).checkout({ paymentSessionId: session, redirectTarget: "_self" });
    } catch {
      onClose();
    }
  }, [mode, session, onOpened, onClose]);

  React.useEffect(() => {
    let off = false;
    void (async () => {
      const phone = isPhone();
      const r = await call<{ apps?: UpiApps; qr?: string; fallback?: boolean }>("/api/c/pay/upi", { payment_session_id: session, qr: !phone });
      if (off) return;
      if (r.ok && r.data.apps) {
        setApps(r.data.apps);
        setState("apps");
      } else if (r.ok && r.data.qr) {
        setQr(r.data.qr);
        setState("qr");
        onOpened();
      } else void checkout();
    })();
    return () => {
      off = true;
    };
  }, [session, checkout, onOpened]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-[28px] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] dark:bg-zinc-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="text-lg font-semibold">Pay {rupeeText(amount)}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex size-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800">
            <X className="size-4" />
          </button>
        </div>
        {state === "loading" || state === "checkout" ? (
          <div className="flex h-40 items-center justify-center text-zinc-400">
            <Loader2 className="size-6 animate-spin" />
          </div>
        ) : state === "qr" && qr ? (
          <div className="mt-4 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="UPI QR code" className="mx-auto size-56 rounded-2xl bg-white p-2" />
            <p className="mt-3 text-sm text-zinc-500">Scan with any UPI app. This page moves on by itself once you have paid.</p>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-zinc-500">Choose your UPI app</p>
            <div className="mt-4 grid grid-cols-5 gap-2">
              {APPS.filter((a) => apps?.[a.key]).map((a) => (
                <a
                  key={a.key}
                  href={apps![a.key]!}
                  onClick={() => onOpened()}
                  className="flex flex-col items-center gap-1.5 rounded-2xl p-1 text-center transition active:scale-95"
                >
                  <span className={`flex size-12 items-center justify-center rounded-2xl text-sm font-bold ${a.color}`}>{a.mark}</span>
                  <span className="text-[11px] leading-tight text-zinc-600 dark:text-zinc-300">{a.name}</span>
                </a>
              ))}
            </div>
            <button type="button" onClick={() => void checkout()} className="mt-4 w-full text-center text-sm font-medium text-zinc-500 underline underline-offset-2">
              Card or net banking
            </button>
          </>
        )}
      </div>
    </div>
  );
}
