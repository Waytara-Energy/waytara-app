"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Clock3, LocateFixed, MapPin, Search, Settings, Wallet as WalletIcon, Zap } from "lucide-react";
import { SampleButton } from "./sample-control";
import type { Scenario } from "@/lib/charge/sample-scenarios";
import { kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import type { SiteBoard } from "@/lib/charge/board-types";
import type { ChargeHistory, FoundCharger, Wallet } from "@/lib/charge/driver";
import { phoneText } from "@/lib/charge/phone";
import { cn } from "@/lib/utils";
import { BottomSheet } from "./bottom-sheet";
import { FoundRow, fetchFound } from "./found-row";
import { chargeCost } from "./history-model";
import { InstallHint } from "./install-hint";
import { Card } from "./kit";
import { MapView, useMyPosition, type MapPin as Pin } from "./map-view";
import { SignInDock } from "./sign-in-dock";

// The app's home (docs/CHARGE_APP_V5.md phase 2), like a food-delivery app: a full-screen map of the chargers around the driver; on top the
// place and the phone number on the left, the wallet, search and settings on the right; a sheet that is dragged up with what is charging
// now, the totals, the chargers nearby and the last charges. Signed out it is the same map, and the sign-in rises when it is needed.

export interface HomeData {
  phone: string;
  boards: SiteBoard[];
  history: ChargeHistory;
  wallet: Wallet | null;
  totals: { charges: number; kwh: number; month_charges: number; month_kwh: number } | null;
  spent: { total: number; month: number } | null;
}

const icon = "inline-flex size-10 items-center justify-center rounded-full bg-white/95 text-zinc-800 shadow-md ring-1 ring-black/5 backdrop-blur dark:bg-zinc-900/95 dark:text-zinc-100";

/** sample: undefined = no sample-data button; null = the button, sample data off; a scenario = on */
export function HomeScreen({ data, sample, sampleOpen }: { data: HomeData | null; sample?: Scenario | null; sampleOpen?: boolean }) {
  const router = useRouter();
  const { me, denied } = useMyPosition();
  const [found, setFound] = React.useState<FoundCharger[] | null>(null);
  const [place, setPlace] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [signIn, setSignIn] = React.useState(false);
  const [raise, setRaise] = React.useState(0);
  const [after, setAfter] = React.useState<string | null>(null);
  // signed out: tapping a charger or the wallet brings up the phone sign-in (the sheet rises); after it, the charger opens
  const askSignIn = React.useCallback((then: string | null) => {
    setSignIn(true);
    setAfter(then);
    setRaise((n) => n + 1);
  }, []);
  const [sheetPx, setSheetPx] = React.useState(300);
  const [range, setRange] = React.useState<"all" | "month">("all");

  // chargers near the driver (all public ones, by name, until the position is known or refused)
  React.useEffect(() => {
    if (!me && !denied) return;
    void fetchFound(me).then((f) => setFound(f ?? []));
  }, [me, denied]);

  React.useEffect(() => {
    if (!me) return;
    void fetch(`/api/c/place?lat=${me.lat}&lng=${me.lng}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((p: { name: string | null; city: string | null } | null) => setPlace(p?.name ?? p?.city ?? null))
      .catch(() => {});
  }, [me]);

  const pins: Pin[] = React.useMemo(
    () =>
      (found ?? [])
        .filter((c) => c.latitude !== null && c.longitude !== null)
        .map((c) => ({ id: c.id, lat: c.latitude!, lng: c.longitude!, tone: c.busy ? "busy" : "free", label: `${c.site_name} · ${c.label}` })),
    [found],
  );
  const onSheet = React.useCallback((px: number) => setSheetPx(px), []);

  const charging = data?.boards.flatMap((b) => b.chargers).find((c) => c.running?.mine) ?? null;
  const sel = selected ? (found ?? []).find((c) => c.id === selected) : null;
  const list = sel ? [sel, ...(found ?? []).filter((c) => c.id !== sel.id)] : (found ?? []);

  return (
    <div className="relative h-dvh overflow-hidden bg-zinc-200 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-50">
      <MapView pins={pins} me={me} selected={selected} onPin={(id) => {
          setSelected(id);
          if (!data) askSignIn(`/charger/${id}`);
        }} padBottom={sheetPx} />

      {/* the top bar over the map */}
      <header className="absolute inset-x-0 top-0 z-10 mx-auto flex max-w-md items-start justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="min-w-0 rounded-2xl bg-white/95 px-3 py-2 shadow-md ring-1 ring-black/5 backdrop-blur dark:bg-zinc-900/95">
          <p className="flex items-center gap-1 text-[15px] font-semibold leading-tight">
            <MapPin className="size-4 shrink-0 text-emerald-500" />
            <span className="truncate">{place ?? (me ? "Near you" : denied ? "Chargers" : "Finding you…")}</span>
            <ChevronDown className="size-3.5 shrink-0 text-zinc-400" />
          </p>
          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{data ? phoneText(data.phone) : "WayTara Charge"}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {sample !== undefined ? <SampleButton scenario={sample} className={icon} startOpen={sampleOpen} /> : null}
          {data?.wallet ? (
            <Link href="/wallet" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/95 px-3 text-sm font-semibold shadow-md ring-1 ring-black/5 backdrop-blur dark:bg-zinc-900/95">
              <WalletIcon className="size-4 text-emerald-500" />
              {rupeeText(data.wallet.available)}
            </Link>
          ) : !data ? (
            <button type="button" onClick={() => askSignIn(null)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-zinc-900 px-4 text-sm font-medium text-white shadow-md dark:bg-white dark:text-zinc-900">
              <WalletIcon className="size-4" /> Sign in
            </button>
          ) : null}
          <Link href="/search" aria-label="Search chargers" className={icon}>
            <Search className="size-[18px]" />
          </Link>
          {data ? (
            <Link href="/profile" aria-label="Settings and profile" className={icon}>
              <Settings className="size-[18px]" />
            </Link>
          ) : null}
        </div>
      </header>

      <BottomSheet start={0} onHeight={onSheet} raise={raise}>
        {signIn && !data ? (
          <div className="pb-4">
            <SignInDock
              onDone={() => {
                if (after) router.push(after);
                else router.refresh();
              }}
              title={after ? "Sign in to charge here" : "Sign in with your phone"}
            />
          </div>
        ) : null}

        {charging ? (
          <Link href={`/c/${charging.id}`} className="mb-3 flex items-center gap-3 rounded-3xl bg-emerald-500 p-4 text-white">
            <Zap className="size-6 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-medium opacity-80">Charging now</span>
              <span className="block truncate text-lg font-semibold">
                {charging.label} · {kwhText(charging.running!.kwh)}
              </span>
            </span>
            <span className="text-sm opacity-90">Open</span>
          </Link>
        ) : null}

        {data ? <Totals data={data} range={range} onRange={setRange} /> : null}

        <div className="mt-4 flex items-center justify-between px-1">
          <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-500">{me ? "Chargers near you" : "Chargers"}</h2>
          {denied ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
              <LocateFixed className="size-3" /> Location off
            </span>
          ) : null}
        </div>
        <div className="mt-2 space-y-2">
          {found === null ? (
            <Card className="py-6 text-center text-sm text-zinc-500">Looking for chargers…</Card>
          ) : list.length === 0 ? (
            <Card className="py-6 text-center text-sm text-zinc-500">No public chargers found yet. Scan the QR on a charger to start.</Card>
          ) : (
            list.slice(0, 12).map((c) => <FoundRow key={c.id} c={c} href={`/charger/${c.id}`} active={c.id === selected} onOpen={data ? undefined : () => askSignIn(`/charger/${c.id}`)} />)
          )}
        </div>

        {data && data.history.charges.length > 0 ? (
          <>
            <div className="mt-5 flex items-center justify-between px-1">
              <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-500">Last charges</h2>
              <Link href="/history" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                <Clock3 className="size-3.5" /> All
              </Link>
            </div>
            <div className="mt-2 space-y-2">
              {data.history.charges.slice(0, 3).map((c) => {
                const cost = chargeCost(c, data.history.payments);
                return (
                  <Link key={c.id} href={`/history/${c.id}`} className="flex items-center justify-between rounded-3xl bg-white p-3.5 dark:bg-zinc-900">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{c.charger}</span>
                      <span className="block text-xs text-zinc-500">
                        {new Date(c.started_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} · {c.site}
                      </span>
                    </span>
                    <span className="text-right text-sm tabular-nums">
                      <span className="block font-medium">{kwhText(c.kwh)}</span>
                      <span className="block text-xs text-zinc-500">{cost !== null ? rupeeText(cost) : "Free"}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </>
        ) : null}
        <InstallHint />
      </BottomSheet>
    </div>
  );
}

function Totals({ data, range, onRange }: { data: HomeData; range: "all" | "month"; onRange: (r: "all" | "month") => void }) {
  // the account's own totals when the server has them, otherwise counted from the charges in the history
  const month = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
  const inMonth = data.history.charges.filter((c) => new Date(c.started_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7) === month);
  const set = range === "month" ? inMonth : data.history.charges;
  const charges = data.totals ? (range === "month" ? data.totals.month_charges : data.totals.charges) : set.length;
  const kwh = data.totals ? (range === "month" ? data.totals.month_kwh : data.totals.kwh) : set.reduce((s, c) => s + (c.kwh ?? 0), 0);
  const spent = set.reduce((s, c) => s + (chargeCost(c, data.history.payments) ?? 0), 0);
  return (
    <button type="button" onClick={() => onRange(range === "all" ? "month" : "all")} className="block w-full text-left" aria-label="Switch between all time and this month">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Charges", String(charges)],
          ["kWh", kwhText(kwh).replace(" kWh", "")],
          ["Spent", rupeeText(spent)],
        ].map(([label, value]) => (
          <span key={label} className="rounded-3xl bg-white p-3.5 dark:bg-zinc-900">
            <span className="block truncate text-lg font-semibold tabular-nums">{value}</span>
            <span className="block text-[11px] text-zinc-500">{label}</span>
          </span>
        ))}
      </div>
      <span className="mt-1.5 flex gap-1 px-1 text-[11px]">
        <span className={cn(range === "all" ? "font-medium text-zinc-900 dark:text-zinc-100" : "text-zinc-400")}>All time</span>
        <span className="text-zinc-300">·</span>
        <span className={cn(range === "month" ? "font-medium text-zinc-900 dark:text-zinc-100" : "text-zinc-400")}>This month</span>
        <span className="ml-auto text-zinc-400">Tap to switch</span>
      </span>
    </button>
  );
}
