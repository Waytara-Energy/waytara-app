"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, FlaskConical, X } from "lucide-react";
import { SAMPLE_COOKIE, SCENARIOS, isScenario, scenarioLabel, type Scenario } from "@/lib/charge/sample-scenarios";

// Sample data (staff test numbers only): the flask button next to the wallet opens a sheet to pick a kind of driver, or the real account.
// Nothing real is read or changed while it is on. See lib/charge/sample-scenarios.ts for how to remove the feature.

/** startOpen: the badge on other pages links home with ?sample=1 */
export function SampleButton({ scenario, className, startOpen = false }: { scenario: Scenario | null; className: string; startOpen?: boolean }) {
  const [open, setOpen] = React.useState(startOpen);
  const mounted = React.useSyncExternalStore(noSubscribe, () => true, () => false);
  React.useEffect(() => {
    if (startOpen) window.history.replaceState(null, "", window.location.pathname);
  }, [startOpen]);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={scenario ? `Sample data: ${scenarioLabel(scenario)}` : "Sample data"}
        className={`${className} ${scenario ? "!bg-amber-400 !text-zinc-900" : ""}`}
      >
        <FlaskConical className="size-[18px]" />
      </button>
      {/* on the page itself: the top bar's own layer would put it under the home sheet */}
      {open && mounted ? createPortal(<SampleSheet scenario={scenario} onClose={() => setOpen(false)} />, document.body) : null}
    </>
  );
}

function SampleSheet({ scenario, onClose }: { scenario: Scenario | null; onClose: () => void }) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  async function pick(s: Scenario | null) {
    setBusy(s ?? "off");
    setError(null);
    const r = await fetch("/api/c/sample", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario: s }) }).catch(() => null);
    if (!r?.ok) {
      setBusy(null);
      return setError(((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? "Could not switch. Try again.");
    }
    window.location.reload();
  }
  const row = "flex w-full items-start gap-3 rounded-2xl px-3 py-2.5 text-left transition active:scale-[0.99]";
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] dark:bg-zinc-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 text-lg font-semibold">
            <FlaskConical className="size-5 text-amber-500" /> Sample data
          </p>
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex size-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800">
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-1 text-sm text-zinc-500">
          See every screen as a different kind of driver. Made-up chargers and charges on this phone only: nothing real is read or changed. A charge you start runs 6× faster and never reaches a charger.
        </p>
        <div className="mt-3 space-y-1">
          <button type="button" disabled={!!busy} onClick={() => pick(null)} className={`${row} ${scenario === null ? "bg-emerald-50 ring-1 ring-emerald-500 dark:bg-emerald-950/40" : "bg-zinc-50 dark:bg-zinc-800/60"}`}>
            <Mark on={scenario === null} busy={busy === "off"} />
            <span>
              <span className="block text-[15px] font-semibold">Off: my real account</span>
              <span className="block text-xs text-zinc-500">The live app with your own data.</span>
            </span>
          </button>
          {SCENARIOS.map((s) => (
            <button key={s.id} type="button" disabled={!!busy} onClick={() => pick(s.id)} className={`${row} ${scenario === s.id ? "bg-amber-50 ring-1 ring-amber-500 dark:bg-amber-950/40" : "bg-zinc-50 dark:bg-zinc-800/60"}`}>
              <Mark on={scenario === s.id} busy={busy === s.id} />
              <span>
                <span className="block text-[15px] font-semibold">{s.label}</span>
                <span className="block text-xs text-zinc-500">{s.detail}</span>
              </span>
            </button>
          ))}
        </div>
        {scenario ? <p className="mt-3 text-xs text-zinc-500">Picking the same one again clears a charge or payment you made in it.</p> : null}
        {error ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p> : null}
      </div>
    </div>
  );
}

function Mark({ on, busy }: { on: boolean; busy: boolean }) {
  return (
    <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${on ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "ring-1 ring-zinc-300 dark:ring-zinc-600"}`}>
      {busy ? <span className="size-2.5 animate-ping rounded-full bg-amber-500" /> : on ? <Check className="size-3.5" /> : null}
    </span>
  );
}

/** On every page but home while sample data is on: a small badge that says which, and opens the picker. */
const noSubscribe = () => () => {};
const readSample = () => {
  const v = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${SAMPLE_COOKIE}=`))
    ?.split("=")[1];
  return isScenario(v) ? v : null;
};

export function SampleBadge() {
  const path = usePathname();
  const s = React.useSyncExternalStore(noSubscribe, readSample, () => null);
  if (!s || path === "/") return null;
  return (
    <Link
      href="/?sample=1"
      className="fixed left-1/2 top-[max(0.25rem,env(safe-area-inset-top))] z-[60] -translate-x-1/2 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-900 shadow"
    >
      Sample · {scenarioLabel(s)}
    </Link>
  );
}
