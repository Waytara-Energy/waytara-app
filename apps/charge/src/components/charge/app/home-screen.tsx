"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { History, LocateFixed, MapPin, Navigation, Search, Settings, Wallet as WalletIcon, X, Zap } from "lucide-react";
import { SampleButton } from "./sample-control";
import type { Scenario } from "@/lib/charge/sample-scenarios";
import { kwhText } from "@/lib/ev";
import type { SiteBoard } from "@/lib/charge/board-types";
import type { ChargeHistory, FoundCharger, Wallet } from "@/lib/charge/driver";
import { phoneText } from "@/lib/charge/phone";
import { fetchFound } from "./found-row";
import { ChargerCard, cardState } from "./charger-card";
import { useFavourites } from "./favourites";
import { MapView, useMyPosition, type MapPin as Pin } from "./map-view";
import { SignInDock } from "./sign-in-dock";

// The app's home (docs/CHARGE_APP_V5.md phase 2): a full-screen map of the chargers around the driver.
// Signed in: on top the place (or the charger chosen) with the phone number, the wallet, past charges and settings; at the bottom the
// locate and search buttons (search opens there with filters) over a carousel of the chargers within 10 km, available ones first; the map
// glides to the card in the middle.
// Signed out: the brand, the map's pins and the sign-in card.

export interface HomeData {
  phone: string;
  boards: SiteBoard[];
  history: ChargeHistory;
  wallet: Wallet | null;
  totals: { charges: number; kwh: number; month_charges: number; month_kwh: number } | null;
  spent: { total: number; month: number } | null;
}

// out-of-service chargers go last
const RANK = { free: 0, busy: 0, off: 1 } as const;
const glass = "inline-flex size-10 items-center justify-center rounded-full bg-white/20 text-white ring-1 ring-white/30 backdrop-blur transition active:scale-95";
const has = (c: FoundCharger, ...ids: string[]) => ids.some((i) => c.place?.facilities.includes(i));
const FILTERS = [
  { id: "free", text: "Available now", test: (c: FoundCharger) => cardState(c) === "free" },
  { id: "fast", text: "Fast DC", test: (c: FoundCharger) => c.rated_kw !== null && c.rated_kw >= 25 },
  { id: "offers", text: "Offers", test: (c: FoundCharger) => !!c.offer || (c.discount_pct ?? 0) > 0 || (c.free_kwh_day ?? 0) > 0 || !!c.place?.cashback?.[c.id] },
  { id: "food", text: "Cafe or food", test: (c: FoundCharger) => has(c, "cafe", "food") },
  { id: "restroom", text: "Rest room", test: (c: FoundCharger) => has(c, "restroom") },
  { id: "rated", text: "4★ and up", test: (c: FoundCharger) => (c.rating?.avg ?? 0) >= 4 },
] as const;
type FilterId = (typeof FILTERS)[number]["id"] | "favs";
const roundBtn = "inline-flex size-12 items-center justify-center rounded-full bg-white text-zinc-800 shadow-[0_8px_24px_-10px_rgba(0,0,0,0.4)] ring-1 ring-black/5 transition active:scale-95 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-white/10";
const slot = "w-full shrink-0 snap-center rounded-[32px] bg-white p-6 text-[15px] text-zinc-500 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.35)] ring-1 ring-black/5 dark:bg-zinc-900 dark:text-zinc-400 dark:ring-white/10";

/** km between two points */
function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** sample: undefined = no sample-data button; null = the button, sample data off; a scenario = on */
export function HomeScreen({ data, sample, sampleOpen }: { data: HomeData | null; sample?: Scenario | null; sampleOpen?: boolean }) {
  const router = useRouter();
  const { me, denied, retry } = useMyPosition();
  const { favs, toggle } = useFavourites();
  const [found, setFound] = React.useState<FoundCharger[] | null>(null);
  const [place, setPlace] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<string | null>(null);
  // signed out: a pin tapped remembers the charger, which opens after the sign-in
  const [after, setAfter] = React.useState<string | null>(null);
  const [q, setQ] = React.useState("");
  const [searching, setSearching] = React.useState(false);
  const [filters, setFilters] = React.useState<FilterId[]>([]);
  // the locate button: the map glides back to the driver (a new key each time)
  const [locate, setLocate] = React.useState(0);
  // location asked again and still refused: the browser blocks it
  const [blocked, setBlocked] = React.useState(false);
  const top = React.useRef<HTMLElement>(null);
  const bottom = React.useRef<HTMLDivElement>(null);
  const cards = React.useRef<HTMLDivElement>(null);
  const [topPx, setTopPx] = React.useState(150);
  const [bottomPx, setBottomPx] = React.useState(360);

  // chargers near the driver: public ones, and those their number is registered for (so again after the sign-in)
  React.useEffect(() => {
    if (!me && !denied) return;
    void fetchFound(me).then((f) => setFound(f ?? []));
  }, [me, denied, data?.phone]);

  React.useEffect(() => {
    if (!me) return;
    void fetch(`/api/c/place?lat=${me.lat}&lng=${me.lng}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((p: { name: string | null; city: string | null } | null) => setPlace(p?.name ?? p?.city ?? null))
      .catch(() => {});
  }, [me]);

  const words = q.trim().toLowerCase();
  // a place typed in the search ("Adyar"): the chargers are listed nearest to it
  const [area, setArea] = React.useState<{ q: string; lat: number; lng: number } | null>(null);
  React.useEffect(() => {
    if (words.length < 3) return;
    const t = setTimeout(() => {
      void fetch(`/api/c/area?q=${encodeURIComponent(words)}${me ? `&lat=${me.lat}&lng=${me.lng}` : ""}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { place: { lat: number; lng: number } | null } | null) => setArea(j?.place ? { q: words, lat: j.place.lat, lng: j.place.lng } : null))
        .catch(() => {});
    }, 450);
    return () => clearTimeout(t);
  }, [words, me]);
  const from = words && area?.q === words ? area : null;

  // Every charger found: working ones before out-of-service ones, then nearest (to the place searched, else the driver; within ~500 m
  // counts as as near), then the fastest; no position at all: the fastest first.
  const shown = React.useMemo(() => {
    const away = (c: FoundCharger) =>
      from && c.latitude !== null && c.longitude !== null ? kmBetween(from, { lat: c.latitude, lng: c.longitude }) : (c.distance_km ?? null);
    const text = (c: FoundCharger) => `${c.site_name} ${c.label} ${c.address ?? ""}`.toLowerCase().includes(words);
    const tests = filters.map((f) => (f === "favs" ? (c: FoundCharger) => favs.has(c.id) : FILTERS.find((x) => x.id === f)!.test));
    return (found ?? [])
      .filter((c) => !words || text(c) || !!from)
      .filter((c) => tests.every((t) => t(c)))
      .map((c) => ({ c, km: away(c), hit: words ? text(c) : false }))
      .sort(
        (a, b) =>
          // a name that matches comes before chargers that are only near the place
          Number(b.hit) - Number(a.hit) ||
          RANK[cardState(a.c)] - RANK[cardState(b.c)] ||
          (a.km !== null && b.km !== null ? Math.round(a.km * 2) - Math.round(b.km * 2) : 0) ||
          (b.c.rated_kw ?? 0) - (a.c.rated_kw ?? 0) ||
          (a.km ?? 0) - (b.km ?? 0),
      )
      .map((x) => x.c);
  }, [found, words, from, filters, favs]);

  const pins: Pin[] = React.useMemo(
    () =>
      shown
        .filter((c) => c.latitude !== null && c.longitude !== null)
        .map((c) => ({ id: c.id, lat: c.latitude!, lng: c.longitude!, tone: cardState(c), label: `${c.site_name} · ${c.label}` })),
    [shown],
  );

  // the map keeps its pins between the header and what is at the bottom
  React.useEffect(() => {
    const t = top.current;
    const b = bottom.current;
    if (!t || !b) return;
    const ro = new ResizeObserver(() => {
      setTopPx(t.offsetHeight);
      setBottomPx(b.offsetHeight);
    });
    ro.observe(t);
    ro.observe(b);
    return () => ro.disconnect();
  }, [data]);

  // a pin tapped: its card slides to the middle; the carousel scrolled: the card in the middle is the charger chosen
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

  const restart = () => {
    setSelected(null);
    cards.current?.scrollTo({ left: 0 });
  };
  const onSearch = (v: string) => {
    setQ(v);
    restart();
  };
  const toggleFilter = (f: FilterId) => {
    setFilters((now) => (now.includes(f) ? now.filter((x) => x !== f) : [...now, f]));
    restart();
  };
  const closeSearch = () => {
    setSearching(false);
    setQ("");
    setFilters([]);
    restart();
  };
  const toMe = () => {
    if (!me) return void askLocation();
    setSelected(null);
    setLocate((k) => k + 1);
  };
  const askLocation = async () => setBlocked(!(await retry()));

  const charging = data?.boards.flatMap((b) => b.chargers).find((c) => c.running?.mine) ?? null;
  const sel = selected ? (shown.find((c) => c.id === selected) ?? null) : null;
  const afterCharger = after ? (found ?? []).find((c) => after === `/charger/${c.id}`) : null;
  // the map glides to: the card in the middle; after a search or a filter, the first match; the driver after the locate button
  const lead = sel ?? (words || filters.length ? (shown[0] ?? null) : null);
  const focus =
    data && lead && lead.latitude !== null && lead.longitude !== null ? { lat: lead.latitude, lng: lead.longitude } : locate && me ? { ...me, key: locate } : null;

  return (
    <div className="relative h-dvh overflow-hidden bg-zinc-200 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-50">
      <MapView
        pins={pins}
        me={me}
        selected={selected}
        focus={focus}
        onPin={(id) => {
          setSelected(id);
          if (data) showCard(id);
          else setAfter(`/charger/${id}`);
        }}
        padTop={topPx}
        padBottom={bottomPx}
      />

      {/* the top bar: the theme colour fading into the map */}
      <header
        ref={top}
        className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-emerald-500 from-40% via-emerald-500/70 via-70% to-emerald-500/0 pb-8 pt-[max(0.75rem,env(safe-area-inset-top))] text-white dark:from-emerald-700 dark:via-emerald-700/70 dark:to-emerald-700/0"
      >
        {data ? (
          <>
            <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4">
              {/* where the driver is, or the charger chosen (tap: back to where the driver is) */}
              <button
                type="button"
                onClick={() => setSelected(null)}
                disabled={!sel}
                className="pointer-events-auto min-w-0 flex-1 text-left disabled:cursor-default"
                aria-label={sel ? "Back to where you are" : undefined}
              >
                <span className="flex items-center gap-1.5 text-[19px] font-semibold leading-tight drop-shadow-sm">
                  {sel ? <Zap className="size-[18px] shrink-0" /> : <MapPin className="size-[18px] shrink-0" />}
                  <span className="truncate">{sel ? sel.site_name : (place ?? (me ? "Near you" : denied ? "Chargers" : "Finding you…"))}</span>
                  {sel ? <X className="size-4 shrink-0 opacity-80" /> : null}
                </span>
                <span className="mt-0.5 block truncate pl-6 text-[13px] text-white/90">
                  {sel ? [sel.label, sel.address].filter(Boolean).join(" · ") : phoneText(data.phone)}
                </span>
              </button>
              <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
                {sample !== undefined ? <SampleButton scenario={sample} className={glass} startOpen={sampleOpen} /> : null}
                <Link href="/wallet" aria-label="Wallet" className={glass}>
                  <WalletIcon className="size-[18px]" />
                </Link>
                <Link href="/history" aria-label="Past charges" className={glass}>
                  <History className="size-[18px]" />
                </Link>
                <Link href="/profile" aria-label="Settings and profile" className={glass}>
                  <Settings className="size-[18px]" />
                </Link>
              </div>
            </div>
          </>
        ) : (
          <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4">
            <span className="flex min-w-0 items-center gap-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/logo.png" alt="WayTara" className="h-[22px] w-auto brightness-0 invert" />
              <span className="text-base font-semibold tracking-tight">Charge</span>
            </span>
            <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
              {sample !== undefined ? <SampleButton scenario={sample} className={glass} startOpen={sampleOpen} /> : null}
              <Link href="/search" aria-label="Search chargers" className={glass}>
                <Search className="size-[18px]" />
              </Link>
            </div>
          </div>
        )}
      </header>

      {!data ? (
        <div ref={bottom} className="absolute inset-x-0 bottom-0 z-10 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-md">
            <SignInDock
              variant="page"
              className="shadow-[0_16px_40px_-16px_rgba(0,0,0,0.35)] ring-1 ring-black/5 dark:ring-white/10"
              onDone={() => {
                if (after) router.push(after);
                else router.refresh();
              }}
              title="Sign in"
              note={afterCharger ? `To charge at ${afterCharger.site_name}. We send a code by SMS.` : "Enter your mobile number. We send a code by SMS."}
            />
          </div>
        </div>
      ) : (
        <div ref={bottom} className="absolute inset-x-0 bottom-0 z-10 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {charging ? (
            <div className="mx-auto mb-3 max-w-md px-4">
              <Link href={`/c/${charging.id}`} className="flex items-center gap-3 rounded-full bg-emerald-500 py-2.5 pl-3 pr-5 text-white shadow-lg">
                <span className="inline-flex size-9 items-center justify-center rounded-full bg-white/20">
                  <Zap className="size-5" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                  Charging · {charging.label} · {kwhText(charging.running!.kwh)}
                </span>
                <span className="text-sm opacity-90">Open</span>
              </Link>
            </div>
          ) : null}

          {denied ? (
            <div className="mx-auto mb-3 max-w-md px-4">
              <div className="flex items-center gap-3 rounded-3xl bg-white p-3.5 shadow-lg ring-1 ring-black/5 dark:bg-zinc-900 dark:ring-white/10">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-300">
                  <LocateFixed className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">Location is off</span>
                  <span className="block text-xs leading-snug text-zinc-500">
                    {blocked ? "Your browser is blocking it. Allow location for this site in its settings, then tap Turn on." : "Turn it on to see the chargers near you and how far they are."}
                  </span>
                </span>
                <button type="button" onClick={() => void askLocation()} className="h-10 shrink-0 rounded-full bg-zinc-900 px-4 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900">
                  Turn on
                </button>
              </div>
            </div>
          ) : null}

          {/* above the cards: back to where I am, and search (opens here with filters; the matches are the cards) */}
          <div className="mx-auto mb-3 max-w-md px-4">
            {searching ? (
              <div>
                <div className="flex items-center gap-2">
                  <label className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white pl-4 pr-2 shadow-[0_8px_24px_-10px_rgba(0,0,0,0.4)] ring-1 ring-black/5 dark:bg-zinc-900 dark:ring-white/10">
                    <Search className="size-[18px] shrink-0 text-zinc-400" />
                    <input
                      type="search"
                      autoFocus
                      enterKeyHint="search"
                      value={q}
                      onChange={(e) => onSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                      placeholder="Site, charger or area"
                      aria-label="Search chargers"
                      className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-zinc-400 [&::-webkit-search-cancel-button]:hidden"
                    />
                    {q ? (
                      <button type="button" onClick={() => onSearch("")} aria-label="Clear the text" className="text-xs font-medium text-zinc-500">
                        Clear
                      </button>
                    ) : null}
                  </label>
                  <button type="button" onClick={closeSearch} aria-label="Close the search" className={roundBtn}>
                    <X className="size-5" />
                  </button>
                </div>
                <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {[...FILTERS.map((f) => ({ id: f.id as FilterId, text: f.text })), { id: "favs" as FilterId, text: "Favourites" }].map((f) => {
                    const on = filters.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleFilter(f.id)}
                        className={
                          on
                            ? "h-9 shrink-0 rounded-full bg-zinc-900 px-3.5 text-[13px] font-medium text-white dark:bg-white dark:text-zinc-900"
                            : "h-9 shrink-0 rounded-full bg-white px-3.5 text-[13px] font-medium text-zinc-700 shadow-sm ring-1 ring-black/5 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-white/10"
                        }
                      >
                        {f.text}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2">
                <span className="flex shrink-0 gap-2">
                  <button type="button" onClick={toMe} aria-label="Show where I am" className={roundBtn}>
                    <Navigation className="size-5" />
                  </button>
                  <button type="button" onClick={() => setSearching(true)} aria-label="Search chargers" className={roundBtn}>
                    <Search className="size-5" />
                  </button>
                </span>
              </div>
            )}
          </div>

          {/* swiped sideways; a pin tapped brings its card to the middle, the card in the middle is shown on the map */}
          <div
            ref={cards}
            onScroll={onCardsScroll}
            className="mx-auto flex max-w-md snap-x snap-mandatory items-stretch gap-3 overflow-x-auto px-4 pb-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {found === null ? (
              <div className={slot}>
                <p className="text-[22px] font-semibold leading-tight tracking-tight text-zinc-900 dark:text-zinc-100">Finding chargers</p>
                <p className="mt-1.5">Looking for WayTara chargers near you…</p>
              </div>
            ) : shown.length === 0 ? (
              words || filters.length ? (
                <div className={slot}>
                  <p className="text-[22px] font-semibold leading-tight tracking-tight text-zinc-900 dark:text-zinc-100">No chargers found</p>
                  <p className="mt-1.5 leading-snug">{words && filters.length ? `Nothing near “${q.trim()}” with these filters` : words ? `Nothing matches “${q.trim()}”` : "Nothing matches these filters"}. Try another name or area, or fewer filters.</p>
                  <button
                    type="button"
                    onClick={closeSearch}
                    className="mt-6 inline-flex h-14 w-full items-center justify-center rounded-2xl bg-zinc-900 text-base font-semibold text-white transition active:scale-[0.99] dark:bg-white dark:text-zinc-900"
                  >
                    Clear the search
                  </button>
                </div>
              ) : (
                <div className={slot}>
                  <p className="text-[22px] font-semibold leading-tight tracking-tight text-zinc-900 dark:text-zinc-100">No chargers yet</p>
                  <p className="mt-1.5">No public charger is listed yet, and your number is not registered at a private one. Scan the QR on a charger to start.</p>
                </div>
              )
            ) : (
              shown.slice(0, 30).map((c) => (
                <ChargerCard
                  key={c.id}
                  c={c}
                  active={c.id === selected}
                  fav={favs.has(c.id)}
                  onFav={() => toggle(c.id)}
                  onSelect={() => router.push(`/charger/${c.id}`)}
                  onCharge={() => router.push(`/c/${c.id}`)}
                />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
