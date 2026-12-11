"use client";

import * as React from "react";
import { ArrowDownUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { kwhText } from "@/lib/ev";
import { amountFor, kwhFor, rupeeText } from "@waytara/charge/money";

// Choosing how much to charge, the way a payment app asks for an amount: one big number in the middle (rupees, or kWh after the swap),
// what it comes to underneath, and quick picks.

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

const KWH_PICKS = [5, 10, 20, 30];
const RUPEE_PICKS = [100, 200, 500, 1000];

export function AmountEntry({ price, value, onChange, maxKwh }: { price: number; value: Amount; onChange: (a: Amount) => void; maxKwh?: number }) {
  const t = amountTotals(value, price);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const width = Math.max(1, value.value.length || 1);
  const tooMuch = maxKwh !== undefined && t.kwh > maxKwh + 1e-9;

  function swap() {
    if (value.by === "amount") onChange({ by: "kwh", value: t.valid || t.kwh > 0 ? String(Math.round(t.kwh * 10) / 10) : "" });
    else onChange({ by: "amount", value: t.amount > 0 ? String(Math.round(t.amount)) : "" });
    inputRef.current?.focus();
  }

  return (
    <div className="flex flex-col items-center">
      <label className="flex items-baseline justify-center gap-1" onClick={() => inputRef.current?.focus()}>
        {value.by === "amount" ? <span className="text-4xl font-semibold text-zinc-400">₹</span> : null}
        <input
          ref={inputRef}
          inputMode="decimal"
          aria-label={value.by === "amount" ? "Amount in rupees" : "Units in kWh"}
          placeholder="0"
          value={value.value}
          onChange={(e) => {
            const v = e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
            const [w, f] = v.split(".");
            onChange({ ...value, value: f === undefined ? w.slice(0, 5) : `${w.slice(0, 5)}.${f.slice(0, value.by === "kwh" ? 1 : 2)}` });
          }}
          style={{ width: `${width + 0.3}ch` }}
          className="bg-transparent text-center text-[64px] font-semibold leading-none tracking-tight tabular-nums outline-none placeholder:text-zinc-300 dark:placeholder:text-zinc-700"
        />
        {value.by === "kwh" ? <span className="text-2xl font-semibold text-zinc-400">kWh</span> : null}
      </label>

      <button
        type="button"
        onClick={swap}
        className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800"
      >
        <ArrowDownUp className="size-3.5 text-zinc-400" />
        {t.kwh > 0 ? (value.by === "amount" ? `${kwhText(t.kwh)} at ${rupeeText(price)}/kWh` : `${rupeeText(t.amount)} at ${rupeeText(price)}/kWh`) : value.by === "amount" ? "Enter kWh instead" : "Enter rupees instead"}
      </button>

      <p className={cn("mt-2 h-4 text-xs", tooMuch || (value.value && !t.valid) ? "text-red-600" : "text-zinc-500")}>
        {tooMuch
          ? `You have ${kwhText(maxKwh!)} to use here.`
          : value.value && !t.valid
            ? `Choose between ${KWH_MIN} and ${KWH_MAX} kWh, at least ${rupeeText(RUPEE_MIN)}.`
            : ""}
      </p>

      <div className="mt-3 flex flex-wrap justify-center gap-2">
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
