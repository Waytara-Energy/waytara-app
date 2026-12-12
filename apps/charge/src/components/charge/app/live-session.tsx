"use client";

import { Square } from "lucide-react";
import { durationText, kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import { kwText, minutesLeft, minutesText } from "@/lib/charge/board-types";
import { Card, Pill } from "./kit";

// The driver's running charge: a ring of kWh delivered against what was booked, then the figures — kWh left, time left, power now, time
// charging, cost so far (and what comes back), and Stop.

export interface LiveFigures {
  startedAt: string;
  kwh: number;
  targetKwh: number | null;
  kw: number | null;
  ratedKw: number | null;
  source: string;
  /** ₹/kWh this charge is billed at (paid, or a registered number billed by the site); null when free */
  price: number | null;
  /** a paid charge: what was paid */
  paid: number | null;
  /** a charge from a wallet: the money held for it (only what is charged is taken; the rest stays in the wallet) */
  held?: number | null;
  test: boolean;
}

export function LiveSession({ f, now, onStop, stopping }: { f: LiveFigures; now: number; onStop: () => void; stopping: boolean }) {
  const share = f.targetKwh ? Math.min(1, f.kwh / f.targetKwh) : null;
  const left = minutesLeft({ targetKwh: f.targetKwh, kwh: f.kwh, kw: f.kw, ratedKw: f.ratedKw });
  const cost = f.price !== null ? f.kwh * f.price : null;
  const back = f.paid !== null && cost !== null ? Math.max(0, f.paid - cost) : null;
  const what = f.source === "paid" ? (f.test ? "Test charge" : "Paid charge") : f.source === "free" ? "Free allowance" : f.source === "wallet" ? "From wallet" : f.source === "family" ? "Family account" : "Your limit";

  return (
    <div className="flex flex-col">
      <div className="relative mx-auto mt-4 size-60">
        <Ring share={share} />
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
            Charging
          </span>
          <span className="mt-1 text-5xl font-semibold tracking-tight tabular-nums">{f.kwh.toFixed(f.kwh < 10 ? 2 : 1)}</span>
          <span className="text-sm text-zinc-500">{f.targetKwh ? `of ${kwhText(f.targetKwh)}` : "kWh"}</span>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2">
        <Stat label="Time left" value={left !== null ? (left === 0 ? "Finishing" : minutesText(left)) : "Until full"} />
        <Stat label="Power now" value={f.kw !== null ? kwText(Math.round(f.kw * 10) / 10) : "–"} />
        <Stat label="kWh left" value={f.targetKwh ? kwhText(Math.max(0, f.targetKwh - f.kwh)) : "–"} />
        <Stat label="Charging for" value={durationText(now - Date.parse(f.startedAt))} />
      </div>

      <Card className="mt-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-zinc-500">{what}</span>
          <span className="font-medium tabular-nums">{cost !== null ? rupeeText(cost) : "Free"}</span>
        </div>
        {f.held != null && f.held > 0 ? (
          <p className="mt-2 text-xs text-zinc-500">
            {rupeeText(f.held)} set aside in the wallet for this charge. Only what you charge is taken; the rest stays in your wallet.
          </p>
        ) : null}
        {f.paid !== null ? (
          <p className="mt-2 text-xs text-zinc-500">
            {f.test
              ? "Test mode: nothing was collected."
              : `${rupeeText(f.paid)} paid. ${back !== null && back > 0.5 ? `About ${rupeeText(back)} comes back to you if you stop now.` : "Anything not used comes back to you right after."}`}
          </p>
        ) : null}
      </Card>

      <Pill tone="danger" className="mt-5" onClick={onStop} busy={stopping}>
        <Square className="size-4" /> Stop charging
      </Pill>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-3.5">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">{value}</p>
    </Card>
  );
}

function Ring({ share }: { share: number | null }) {
  const r = 108;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 240 240" className="size-full -rotate-90" aria-hidden>
      <circle cx="120" cy="120" r={r} fill="none" strokeWidth="14" className="stroke-white dark:stroke-zinc-900" />
      {share === null ? (
        <circle cx="120" cy="120" r={r} fill="none" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${c * 0.22} ${c}`} className="origin-center animate-spin stroke-emerald-500 [animation-duration:2.4s]" />
      ) : (
        <circle
          cx="120"
          cy="120"
          r={r}
          fill="none"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${Math.max(0.02, share) * c} ${c}`}
          className="stroke-emerald-500 transition-[stroke-dasharray] duration-700"
        />
      )}
    </svg>
  );
}
