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
import { ChargerCard, cardState } from "./charger-card";
import { distanceText } from "@/lib/charge/route";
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

const RADIUS_KM = 10;
const RANK = { free: 0, busy: 1, off: 2 } as const;
const glass = "inline-flex size-10 items-center justify-center rounded-full bg-white/20 text-white ring-1 ring-white/30 backdrop-blur transition active:scale-95";

/** sample: undefined = no sample-data button; null = the button, sample data off; a scenario = on */
export function HomeScreen({ data, sample, sampleOpen }: { data: HomeData | null; sample?: Scenario | null; sampleOpen?: boolean }) {
  const router = useRouter();
  const { me, denied } = useMyPosition();
  const [found, setFound] = React.useState<FoundCharger[] | null>(null);
  const [place, setPlace] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<string | null>(null);
  // signed out: "Charge here" on a card remembers the charger, which opens after the sign-in
  const [after, setAfter] = React.useState<string | null>(null);
  const [sheetPx, setSheetPx] = React.useState(300);
  const [typing, setTyping] = React.useState(false);
  const dock = React.useRef<HTMLDivElement>(null);
  const cards = React.useRef<HTMLDivElement>(null);
  const bottom = React.useRef<HTMLDivElement>(null);
  const [bottomPx, setBottomPx] = React.useState(360);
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

  // the chargers within 10 km, available ones first, then nearest; none that close: the nearest five (far)
  const nearby = React.useMemo(() => {
    const all = found ?? [];
    if (!me) return { list: [...all].sort((a, b) => RANK[cardState(a)] - RANK[cardState(b)]), far: false };
    const within = all.filter((c) => c.distance_km !== null && c.distance_km <= RADIUS_KM).sort((a, b) => RANK[cardState(a)] - RANK[cardState(b)] || a.distance_km! - b.distance_km!);
    if (within.length) return { list: within, far: false };
    return { list: [...all].sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0)).slice(0, 5), far: true };
  }, [found, me]);

  const pins: Pin[] = React.useMemo(
    () =>
      nearby.list
        .filter((c) => c.latitude !== null && c.longitude !== null)
        .map((c) => ({ id: c.id, lat: c.latitude!, lng: c.longitude!, tone: cardState(c), label: `${c.site_name} · ${c.label}` })),
    [nearby],
  );

  // signed out: the map keeps its pins above the carousel and the phone card
  React.useEffect(() => {
    const el = bottom.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBottomPx(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [data]);

  // a pin tapped: its card slides to the middle; the carousel scrolled: the card in the middle is the selected pin
  const showCard = React.useCallback((id: string) => {
    cards.current?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, []);
  const scrollTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCardsScroll = React.useCallback(() => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      const box = cards.current;
      if (!box) return;
      const mid = box.scrollLeft + box.clientWidth / 2;
      let best: { id: string; d: number } | null = null;
      for (const el of Array.from(box.querySelectorAll<HTMLElement>("[data-id]"))) {
        const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid);
        if (!best || d < best.d) best = { id: el.dataset.id!, d };
      }
      if (best) setSelected(best.id);
    }, 120);
  }, []);
  const chargeAt = (c: FoundCharger) => {
    setSelected(c.id);
    setAfter(`/charger/${c.id}`);
    dock.current?.querySelector<HTMLInputElement>("input")?.focus();
  };
  const onSheet = React.useCallback((px: number) => setSheetPx(px), []);

  const charging = data?.boards.flatMap((b) => b.chargers).find((c) => c.running?.mine) ?? null;
  const sel = selected ? nearby.list.find((c) => c.id === selected) : null;
  const list = sel ? [sel, ...nearby.list.filter((c) => c.id !== sel.id)] : nearby.list;
  const afterCharger = after ? nearby.list.find((c) => after === `/charger/${c.id}`) : null;
  const subline = data
    ? phoneText(data.phone)
    : found === null
      ? "Finding chargers…"
      : !me
        ? `${nearby.list.length} charger${nearby.list.length === 1 ? "" : "s"}`
        : nearby.far
          ? nearby.list[0]?.distance_km != null
            ? `No chargers within ${RADIUS_KM} km · nearest ${distanceText(nearby.list[0].distance_km * 1000)}`
            : `No chargers within ${RADIUS_KM} km`
          : `${nearby.list.length} charger${nearby.list.length === 1 ? "" : "s"} within ${RADIUS_KM} km`;

  return (
    <div className="relative h-dvh overflow-hidden bg-zinc-200 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-50">
      <MapView
        pins={pins}
        me={me}
        selected={selected}
        onPin={(id) => {
          setSelected(id);
          if (!data) showCard(id);
        }}
        padBottom={data ? sheetPx : bottomPx}
      />

      {/* the top bar: the theme colour fading into the map, the brand and the buttons, the place without a card */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-emerald-500 from-40% via-emerald-500/70 via-70% to-emerald-500/0 pb-12 pt-[max(0.75rem,env(safe-area-inset-top))] text-white dark:from-emerald-700 dark:via-emerald-700/70 dark:to-emerald-700/0">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4">
          <span className="flex items-center gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo.png" alt="WayTara" className="h-[22px] w-auto brightness-0 invert" />
            <span className="text-base font-semibold tracking-tight">Charge</span>
          </span>
          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
            {sample !== undefined ? <SampleButton scenario={sample} className={glass} startOpen={sampleOpen} /> : null}
            {data?.wallet ? (
              <Link href="/wallet" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/20 px-3 text-sm font-semibold ring-1 ring-white/30 backdrop-blur">
                <WalletIcon className="size-4" />
                {rupeeText(data.wallet.available)}
              </Link>
            ) : null}
            <Link href="/search" aria-label="Search chargers" className={glass}>
              <Search className="size-[18px]" />
            </Link>
            {data ? (
              <Link href="/profile" aria-label="Settings and profile" className={glass}>
                <Settings className="size-[18px]" />
              </Link>
            ) : null}
          </div>
        </div>
        <div className="mx-auto mt-3 max-w-md px-4">
          <p className="flex items-center gap-1.5 text-[19px] font-semibold leading-tight drop-shadow-sm">
            <MapPin className="size-[18px] shrink-0" />
            <span className="truncate">{place ?? (me ? "Near you" : denied ? "Chargers" : "Finding you…")}</span>
            {denied ? null : <ChevronDown className="size-4 shrink-0 opacity-80" />}
          </p>
          <p className="mt-0.5 truncate pl-6 text-[13px] text-white/90">
            {subline}
            {denied && !data ? (
              <span className="ml-1.5 inline-flex items-center gap-1">
                · <LocateFixed className="size-3" /> location off
              </span>
            ) : null}
          </p>
        </div>
      </header>

      {!data ? (
        <div ref={bottom} className="absolute inset-x-0 bottom-0 z-10 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {/* the chargers around, swiped sideways (hidden while typing, for the keyboard) */}
          {typing ? null : (
            <div ref={cards} onScroll={onCardsScroll} className="mx-auto flex max-w-md snap-x snap-mandatory gap-3 overflow-x-auto px-[7%] pb-3 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {found === null ? (
                <div className="w-[86%] max-w-[340px] shrink-0 snap-center rounded-[28px] bg-white p-5 text-sm text-zinc-500 shadow-lg dark:bg-zinc-900">Looking for chargers near you…</div>
              ) : nearby.list.length === 0 ? (
                <div className="w-[86%] max-w-[340px] shrink-0 snap-center rounded-[28px] bg-white p-5 text-sm text-zinc-500 shadow-lg dark:bg-zinc-900">No public chargers yet. Scan the QR on a charger to start.</div>
              ) : (
                nearby.list.slice(0, 12).map((c) => <ChargerCard key={c.id} c={c} active={c.id === selected} onSelect={() => setSelected(c.id)} onCharge={() => chargeAt(c)} />)
              )}
            </div>
          )}
          <div ref={dock} className="mx-auto max-w-md px-3" onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}>
            <SignInDock
              className="shadow-[0_12px_32px_-12px_rgba(0,0,0,0.3)] ring-1 ring-black/5 dark:ring-white/10"
              onDone={() => {
                if (after) router.push(after);
                else router.refresh();
              }}
              title={afterCharger ? `Sign in to charge at ${afterCharger.site_name}` : "Sign in to charge"}
            />
          </div>
        </div>
      ) : (
      <BottomSheet start={0} onHeight={onSheet}>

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
            list.slice(0, 12).map((c) => <FoundRow key={c.id} c={c} href={`/charger/${c.id}`} active={c.id === selected} />)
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
      )}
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
