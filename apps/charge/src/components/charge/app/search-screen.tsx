"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Search, X } from "lucide-react";
import type { FoundCharger } from "@/lib/charge/driver";
import { cn } from "@/lib/utils";
import { FoundRow, fetchFound } from "./found-row";
import { Card, Screen } from "./kit";
import { useMyPosition } from "./map-view";

// Search (phase 3): the bar takes the whole top, chargers are listed nearest first as you type (site, charger or address), with filters.

type Filter = "available" | "free" | "fast" | "offers";
const FILTERS: [Filter, string][] = [
  ["available", "Available"],
  ["free", "Free kWh"],
  ["fast", "Fast (22 kW+)"],
  ["offers", "Offers"],
];

export function filterFound(list: FoundCharger[], on: Set<Filter>): FoundCharger[] {
  return list.filter(
    (c) =>
      (!on.has("available") || (!c.busy && c.availability !== "offline")) &&
      (!on.has("free") || (c.free_kwh_day ?? 0) > 0) &&
      (!on.has("fast") || (c.rated_kw ?? 0) >= 22) &&
      (!on.has("offers") || !!c.offer || (c.discount_pct ?? 0) > 0 || !!c.place?.cashback?.[c.id]),
  );
}

export function SearchScreen() {
  const router = useRouter();
  const { me, denied } = useMyPosition();
  const [q, setQ] = React.useState("");
  const [on, setOn] = React.useState<Set<Filter>>(new Set());
  const [list, setList] = React.useState<FoundCharger[] | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    if (!me && !denied) return;
    const t = setTimeout(() => {
      void fetchFound(me, q.trim()).then((f) => {
        setFailed(f === null);
        setList(f ?? []);
      });
    }, 250);
    return () => clearTimeout(t);
  }, [q, me, denied]);

  const shown = list ? filterFound(list, on) : null;
  const toggle = (f: Filter) =>
    setOn((s) => {
      const n = new Set(s);
      if (n.has(f)) n.delete(f);
      else n.add(f);
      return n;
    });

  return (
    <Screen>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => router.back()} aria-label="Back" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white dark:bg-zinc-900">
          <ArrowLeft className="size-5" />
        </button>
        <label className="flex h-12 flex-1 items-center gap-2 rounded-full bg-white px-4 ring-1 ring-zinc-200 focus-within:ring-2 focus-within:ring-emerald-500 dark:bg-zinc-900 dark:ring-zinc-800">
          <Search className="size-4 text-zinc-400" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search a place, site or charger"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-zinc-400"
            enterKeyHint="search"
          />
          {q ? (
            <button type="button" onClick={() => setQ("")} aria-label="Clear">
              <X className="size-4 text-zinc-400" />
            </button>
          ) : null}
        </label>
      </div>

      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map(([f, label]) => (
          <button
            key={f}
            type="button"
            onClick={() => toggle(f)}
            className={cn(
              "h-9 shrink-0 rounded-full px-4 text-sm font-medium ring-1 transition",
              on.has(f) ? "bg-zinc-900 text-white ring-zinc-900 dark:bg-white dark:text-zinc-900" : "bg-white text-zinc-700 ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="mt-4 px-1 text-xs font-medium uppercase tracking-wider text-zinc-500">{me ? "Nearest first" : denied ? "Location is off: by name" : "Finding you…"}</p>
      <div className="mt-2 space-y-2">
        {shown === null ? (
          <Card className="py-6 text-center text-sm text-zinc-500">Searching…</Card>
        ) : failed ? (
          <Card className="py-6 text-center text-sm text-zinc-500">Chargers could not be loaded. Check your connection.</Card>
        ) : shown.length === 0 ? (
          <Card className="py-6 text-center text-sm text-zinc-500">No chargers match{q ? ` “${q}”` : ""}.</Card>
        ) : (
          shown.map((c) => <FoundRow key={c.id} c={c} href={`/charger/${c.id}`} />)
        )}
      </div>
    </Screen>
  );
}
