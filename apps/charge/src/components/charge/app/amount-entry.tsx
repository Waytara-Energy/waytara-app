"use client";

import * as React from "react";
import { ArrowLeftRight, Delete } from "lucide-react";
import { cn } from "@/lib/utils";
import { kwhText } from "@/lib/ev";
import { amountFor, kwhFor, rupeeText } from "@waytara/charge/money";

// Choosing how much to charge (docs/CHARGE_APP_V5.md phase 4): one big amount, ₹ by default; tapping the ₹ (with its ⇄ badge) swaps to kWh.
// A hint pulses the first two times only. The app's own keypad (no phone keyboard), and quick picks.

export type Amount = { by: "amount" | "kwh"; value: string };
export const KWH_MIN = 0.5;
export const KWH_MAX = 200;
export const RUPEE_MIN = 10;

export function amountTotals(a: Amount, price: number): { kwh: number; amount: number; valid: boolean } {
  const n = Number(a.value);
  if (!a.value || !Number.isFinite(n) || n <= 0) return { kwh: 0, amount: 0, valid: false };
  const kwh = a.by === "kwh" ? n : kwhFor(n, price);
  const amount = a.by === "kwh" ? amountFor(n, price) : n;
  return { kwh, amount, valid: kwh >= KWH_MIN && kwh <= KWH_MAX && amount >= RUPEE_MIN };
}

/** One key on the keypad applied to the amount typed so far: up to 5 digits, and 2 decimals for rupees or 1 for kWh. */
export function pressKey(value: string, key: string, by: Amount["by"]): string {
  if (key === "back") return value.slice(0, -1);
  if (key === ".") return value.includes(".") ? value : (value || "0") + ".";
  const next = value + key;
  const [w, f] = next.split(".");
  if (f === undefined) {
    const whole = w.replace(/^0+(?=\d)/, "");
    return whole.length > 5 ? value : whole;
  }
  return f.length > (by === "kwh" ? 1 : 2) ? value : next;
}

const KWH_PICKS = [5, 10, 20, 30];
const RUPEE_PICKS = [100, 200, 500, 1000];
const HINT = "wt-swap-hint";
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"];

export function AmountEntry({ price, value, onChange, maxKwh }: { price: number; value: Amount; onChange: (a: Amount) => void; maxKwh?: number }) {
  const t = amountTotals(value, price);
  const tooMuch = maxKwh !== undefined && t.kwh > maxKwh + 1e-9;
  const [hint, setHint] = React.useState(false);

  // the swap hint: shown the first two times this screen is opened, then never again
  React.useEffect(() => {
    const n = Number(localStorage.getItem(HINT) ?? "0");
    if (n >= 2) return;
    localStorage.setItem(HINT, String(n + 1));
    const t1 = setTimeout(() => setHint(true), 0);
    const t2 = setTimeout(() => setHint(false), 6000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  function swap() {
    setHint(false);
    localStorage.setItem(HINT, "2");
    if (value.by === "amount") onChange({ by: "kwh", value: t.kwh > 0 ? String(Math.round(t.kwh * 10) / 10) : "" });
    else onChange({ by: "amount", value: t.amount > 0 ? String(Math.round(t.amount)) : "" });
  }

  const unit = value.by === "amount" ? "₹" : "kWh";
  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={swap}
          aria-label={value.by === "amount" ? "Enter kWh instead of rupees" : "Enter rupees instead of kWh"}
          className={cn(
            "relative inline-flex h-14 items-center justify-center rounded-2xl px-3 text-3xl font-semibold text-zinc-400 ring-1 ring-zinc-200 dark:ring-zinc-800",
            value.by === "kwh" && "text-xl",
            hint && "animate-pulse ring-2 ring-emerald-500",
          )}
        >
          {unit}
          <span className="absolute -bottom-1.5 -right-1.5 inline-flex size-5 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-zinc-100 dark:ring-zinc-950">
            <ArrowLeftRight className="size-3" />
          </span>
        </button>
        <span aria-live="polite" className={cn("text-[64px] font-semibold leading-none tracking-tight tabular-nums", !value.value && "text-zinc-300 dark:text-zinc-700")}>
          {value.value || "0"}
        </span>
      </div>
      <p className={cn("mt-2 h-4 text-xs", hint ? "font-medium text-emerald-600" : tooMuch || (value.value && !t.valid) ? "text-red-600" : "text-zinc-500")}>
        {hint
          ? value.by === "amount"
            ? "Tap ₹ to enter kWh"
            : "Tap kWh to enter rupees"
          : tooMuch
            ? `You have ${kwhText(maxKwh!)} to use here.`
            : value.value && !t.valid
              ? `Choose between ${KWH_MIN} and ${KWH_MAX} kWh, at least ${rupeeText(RUPEE_MIN)}.`
              : t.kwh > 0
                ? value.by === "amount"
                  ? `≈ ${kwhText(t.kwh)} at ${rupeeText(price)}/kWh`
                  : `${rupeeText(t.amount)} at ${rupeeText(price)}/kWh`
                : `${rupeeText(price)}/kWh`}
      </p>

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {(value.by === "kwh" ? KWH_PICKS : RUPEE_PICKS).map((p) => {
          const on = value.value === String(p);
          return (
            <button
              key={p}
              type="button"
              onClick={() => onChange({ ...value, value: String(p) })}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-medium transition",
                on ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "bg-white text-zinc-700 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-800",
              )}
            >
              {value.by === "kwh" ? `${p} kWh` : rupeeText(p)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The app's number keypad. */
export function Keypad({ value, onChange }: { value: Amount; onChange: (a: Amount) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Keypad">
      {KEYS.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange({ ...value, value: pressKey(value.value, k, value.by) })}
          aria-label={k === "back" ? "Delete" : k}
          className="flex h-12 items-center justify-center rounded-2xl bg-white text-xl font-medium transition active:scale-95 active:bg-zinc-200 dark:bg-zinc-900 dark:active:bg-zinc-800"
        >
          {k === "back" ? <Delete className="size-5" /> : k}
        </button>
      ))}
    </div>
  );
}
