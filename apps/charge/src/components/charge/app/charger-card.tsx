"use client";

import * as React from "react";
import { Heart, Lock, Navigation, Star, Zap } from "lucide-react";
import { PlugType2 } from "./plug-icon";
import { rupeeText } from "@waytara/charge/money";
import { backText } from "@waytara/charge/status";
import { kwText } from "@/lib/charge/board-types";
import type { FoundCharger } from "@/lib/charge/driver";
import { registeredNote, registeredTitle } from "@/lib/charge/registered";
import { distanceText } from "@/lib/charge/route";
import { offText } from "@/lib/ev";
import { cn } from "@/lib/utils";
import { cashbackText } from "./place";

// A charger in the home carousel, kept minimal: the site with a heart (favourite), the charger and its area; power, distance (directions)
// and its state now; ratings and offers only when there are some; the price with "Charge here".

export type CardState = "free" | "busy" | "off";

export const cardState = (c: FoundCharger): CardState => (c.availability === "offline" ? "off" : c.availability === "in_use" || c.availability === "yours" || c.busy ? "busy" : "free");

const STATE = { free: "Available", busy: "In use" };

/** Where in the city: the last two parts of the address ("12 Rajiv Gandhi Salai, Thoraipakkam, Chennai" -> "Thoraipakkam, Chennai"). */
const areaOf = (address: string | null) => address?.split(",").map((x) => x.trim()).filter(Boolean).slice(-2).join(", ") || null;

/** The state now; in use with an estimate: when it should be free. */
function stateText(c: FoundCharger, state: CardState): string {
  if (state === "off") return offText(c.status);
  if (c.place && !c.place.open_now) return "Closed now";
  if (state === "busy" && c.free_in_min) return c.free_in_min >= 60 ? `Free in ${Math.floor(c.free_in_min / 60)} h ${c.free_in_min % 60 ? `${c.free_in_min % 60} m` : ""}`.trim() : `Free in ${c.free_in_min} min`;
  return STATE[state];
}

export const ChargerCard = React.forwardRef<
  HTMLDivElement,
  { c: FoundCharger; active?: boolean; fav?: boolean; onFav?: () => void; onCharge: () => void; onSelect?: () => void }
>(function ChargerCard({ c, active, fav, onFav, onCharge, onSelect }, ref) {
  const state = cardState(c);
  const off = state === "off";
  const own = registeredTitle(c);
  const discounted = !own && c.discount_pct !== null && c.discount_pct > 0 && c.price_per_kwh !== null && c.price_now !== null && c.price_now < c.price_per_kwh;
  // the discount, unless the site's offer already says it, then the offer, then free kWh unless the offer says it
  const saysPct = !!c.offer && new RegExp(`${c.discount_pct}\\s*%`).test(c.offer);
  const offer = [registeredNote(c), discounted && !saysPct ? `${c.discount_pct} % off` : null, c.offer, cashbackText(c.place ?? null, c.id), c.free_kwh_day && !/kwh/i.test(c.offer ?? "") ? `${c.free_kwh_day} kWh free a day` : null]
    .filter(Boolean)
    .join(" · ");
  const route = c.latitude !== null && c.longitude !== null ? `https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}` : null;
  const [now] = React.useState(() => Date.now());
  const back = c.status?.down ? backText(c.status.back, now) : null;
  const sub = [c.label, areaOf(c.address)].filter(Boolean).join(" • ");

  return (
    <div
      ref={ref}
      data-id={c.id}
      onClick={onSelect}
      className={cn(
        "flex w-full shrink-0 snap-center flex-col rounded-[32px] bg-white p-6 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.35)] ring-1 ring-black/5 transition dark:bg-zinc-900 dark:ring-white/10",
        active && "ring-2 ring-emerald-500 dark:ring-emerald-500",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[22px] font-semibold leading-tight tracking-tight">{c.site_name}</p>
          <p className="mt-1.5 truncate text-sm text-zinc-500 dark:text-zinc-400">
            {c.private ? (
              <>
                <Lock className="mr-1 inline size-3.5 -translate-y-px" />
                Private •{" "}
              </>
            ) : null}
            {sub}
          </p>
        </div>
        {onFav ? (
          <button
            type="button"
            aria-label={fav ? "Remove from favourites" : "Add to favourites"}
            aria-pressed={fav}
            onClick={(e) => {
              e.stopPropagation();
              onFav();
            }}
            className="inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-zinc-200 transition active:scale-90 dark:bg-zinc-800 dark:ring-zinc-700"
          >
            <Heart className={cn("size-5", fav ? "fill-rose-500 text-rose-500" : "text-zinc-400")} />
          </button>
        ) : null}
      </div>

      <div className="mt-7 grid grid-cols-[1fr_1fr_1.3fr] gap-3">
        <Fact icon={<Zap />} text={c.rated_kw !== null ? kwText(c.rated_kw) : "—"} />
        {route ? (
          <a href={route} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} aria-label="Directions" className="min-w-0">
            <Fact icon={<Navigation />} text={c.distance_km !== null ? distanceText(c.distance_km * 1000) : "Directions"} />
          </a>
        ) : (
          <Fact icon={<Navigation />} text="—" />
        )}
        <Fact icon={<PlugType2 />} text={stateText(c, state)} tone={state} />
      </div>

      {/* the owner's word: when it is back, and the short update */}
      {back || c.status?.update ? (
        <p className="mt-5 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm leading-snug text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{[back, c.status?.update].filter(Boolean).join(" · ")}</p>
      ) : null}

      {/* ratings and offers, only when there are some */}
      {c.rating || offer ? (
        <p className="mt-6 line-clamp-2 border-t border-zinc-100 pt-4 text-sm leading-relaxed text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          {c.rating ? (
            <span className="whitespace-nowrap">
              <Star className="mr-1 inline size-3.5 -translate-y-px fill-amber-400 text-amber-400" />
              <span className="font-medium text-zinc-800 dark:text-zinc-200">{c.rating.avg.toFixed(1)}</span> ({c.rating.count} review{c.rating.count === 1 ? "" : "s"})
            </span>
          ) : null}
          {c.rating && offer ? " · " : null}
          {offer ? <span className="text-emerald-700 dark:text-emerald-400">{offer}</span> : null}
        </p>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-3 pt-7">
        <p className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
          {own ? (
            <span className="text-2xl font-semibold tracking-tight">{own}</span>
          ) : c.price_now !== null ? (
            <>
              <span className="text-[34px] font-semibold leading-none tracking-tight tabular-nums">{rupeeText(c.price_now)}</span>
              {/* "/kWh" with the price before the discount over it, so a long price still leaves room for the button */}
              <span className="flex flex-col text-xs leading-tight text-zinc-500">
                {discounted ? <s className="text-zinc-400">{rupeeText(c.price_per_kwh!)}</s> : null}
                <span>/kWh</span>
              </span>
            </>
          ) : (
            <span className="text-lg font-semibold">{c.free_kwh_day !== null ? "Free to charge" : "Registered numbers"}</span>
          )}
        </p>
        <button
          type="button"
          disabled={off}
          onClick={(e) => {
            e.stopPropagation();
            onCharge();
          }}
          className="inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-zinc-900 px-6 text-base font-semibold text-white transition active:scale-95 disabled:bg-zinc-200 disabled:text-zinc-500 dark:bg-white dark:text-zinc-900 dark:disabled:bg-zinc-800"
        >
          {off ? "Unavailable" : "Charge here"}
        </button>
      </div>
    </div>
  );
});

function Fact({ icon, text, tone }: { icon: React.ReactElement<{ className?: string; strokeWidth?: number }>; text: string; tone?: CardState }) {
  return (
    <div className="min-w-0">
      {React.cloneElement(icon, {
        className: cn("size-6", tone === "free" ? "text-emerald-500" : tone === "busy" ? "text-amber-500" : "text-zinc-500 dark:text-zinc-400"),
        strokeWidth: 1.6,
      })}
      <p className="mt-3 truncate text-base font-medium tabular-nums">{text}</p>
    </div>
  );
}
