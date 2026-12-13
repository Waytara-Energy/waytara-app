"use client";

import * as React from "react";
import { BatteryCharging, Heart, Navigation, PlugZap, Star, Sun, Tag, UtilityPole, Zap } from "lucide-react";
import { rupeeText } from "@waytara/charge/money";
import { kwText } from "@/lib/charge/board-types";
import type { FoundCharger } from "@/lib/charge/driver";
import { distanceText } from "@/lib/charge/route";
import { cn } from "@/lib/utils";

// A charger in the home carousel: the site with a heart (favourite), where it is; power, directions and its state now; what powers the
// site, drivers' ratings and the offer; the price with "Charge here".

export type CardState = "free" | "busy" | "off";

export const cardState = (c: FoundCharger): CardState => (c.availability === "offline" ? "off" : c.availability === "in_use" || c.availability === "yours" || c.busy ? "busy" : "free");

const STATE = {
  free: { text: "Available", icon: "text-emerald-500" },
  busy: { text: "In use", icon: "text-amber-500" },
  off: { text: "Offline", icon: "text-zinc-400" },
};

/** What powers the site, from sites.power_package. */
export function powerText(p: string | null | undefined): { icon: React.ReactNode; text: string } {
  if (p === "solar_battery_inverter_ev") return { icon: <Sun className="size-4 text-amber-500" />, text: "Solar powered · battery backup" };
  if (p === "solar_inverter_ev") return { icon: <Sun className="size-4 text-amber-500" />, text: "Solar powered in the day" };
  if (p === "inverter_battery_ev") return { icon: <BatteryCharging className="size-4 text-emerald-500" />, text: "Battery backup in power cuts" };
  return { icon: <UtilityPole className="size-4 text-zinc-400" />, text: "Grid power" };
}

export const ChargerCard = React.forwardRef<
  HTMLDivElement,
  { c: FoundCharger; active?: boolean; fav?: boolean; onFav?: () => void; onCharge: () => void; onSelect?: () => void }
>(function ChargerCard({ c, active, fav, onFav, onCharge, onSelect }, ref) {
  const state = cardState(c);
  const st = STATE[state];
  const off = state === "off";
  const discounted = c.discount_pct !== null && c.discount_pct > 0 && c.price_per_kwh !== null && c.price_now !== null && c.price_now < c.price_per_kwh;
  const dc = c.rated_kw !== null && c.rated_kw >= 25;
  // the discount, unless the site's offer already says it
  const saysPct = !!c.offer && new RegExp(`${c.discount_pct}\\s*%`).test(c.offer);
  const offer = [discounted && !saysPct ? `${c.discount_pct} % off` : null, c.offer, c.free_kwh_day && !/kwh/i.test(c.offer ?? "") ? `${c.free_kwh_day} kWh free a day` : null].filter(Boolean).join(" · ");
  const power = powerText(c.power);
  const route = c.latitude !== null && c.longitude !== null ? `https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}` : null;

  return (
    <div
      ref={ref}
      data-id={c.id}
      onClick={onSelect}
      className={cn(
        "flex w-[86%] max-w-[340px] shrink-0 snap-center flex-col rounded-[28px] bg-white p-5 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.3)] ring-1 ring-black/5 transition dark:bg-zinc-900 dark:ring-white/10",
        active && "ring-2 ring-emerald-500 dark:ring-emerald-500",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[19px] font-semibold leading-tight tracking-tight">{c.site_name}</p>
          <p className="mt-1 truncate text-[13px] text-zinc-500 dark:text-zinc-400">{[c.label, c.address].filter(Boolean).join(" · ")}</p>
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
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-zinc-200 transition active:scale-90 dark:bg-zinc-800 dark:ring-zinc-700"
          >
            <Heart className={cn("size-5", fav ? "fill-rose-500 text-rose-500" : "text-zinc-400")} />
          </button>
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Fact icon={<Zap className="size-5" />} value={c.rated_kw !== null ? kwText(c.rated_kw) : "—"} label={dc ? "DC fast" : "AC"} />
        {route ? (
          <a href={route} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="min-w-0 rounded-xl active:bg-zinc-50 dark:active:bg-zinc-800">
            <Fact icon={<Navigation className="size-5" />} value={c.distance_km !== null ? distanceText(c.distance_km * 1000) : "Route"} label="Directions" />
          </a>
        ) : (
          <Fact icon={<Navigation className="size-5" />} value="—" label="Directions" />
        )}
        <Fact icon={<PlugZap className={cn("size-5", st.icon)} />} value={st.text} label="right now" />
      </div>

      <div className="mt-4 space-y-2 border-t border-zinc-100 pt-3.5 text-[13px] text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
        <Info icon={power.icon} text={power.text} />
        {c.rating ? (
          <Info
            icon={<Star className="size-4 fill-amber-400 text-amber-400" />}
            text={
              <>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">{c.rating.avg.toFixed(1)}</span> · {c.rating.count} review{c.rating.count === 1 ? "" : "s"}
              </>
            }
          />
        ) : (
          <Info icon={<Star className="size-4 text-zinc-300 dark:text-zinc-600" />} text="No reviews yet" />
        )}
        {offer ? <Info icon={<Tag className="size-4 text-emerald-600" />} text={<span className="font-medium text-emerald-700 dark:text-emerald-400">{offer}</span>} /> : null}
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 pt-4">
        <p className="min-w-0 leading-none">
          {c.price_now !== null ? (
            <>
              {/* the price before the discount on its own small line, so a long price never runs into the button */}
              {discounted ? <s className="mb-1 block text-xs text-zinc-400">{rupeeText(c.price_per_kwh!)}/kWh</s> : null}
              <span className="whitespace-nowrap">
                <span className="text-[26px] font-semibold tracking-tight tabular-nums">{rupeeText(c.price_now)}</span>
                <span className="ml-0.5 text-sm text-zinc-500">/kWh</span>
              </span>
            </>
          ) : (
            <span className="text-base font-semibold">{c.free_kwh_day !== null ? "Free to charge" : "Registered numbers"}</span>
          )}
        </p>
        <button
          type="button"
          disabled={off}
          onClick={(e) => {
            e.stopPropagation();
            onCharge();
          }}
          className="inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-zinc-900 px-5 text-[15px] font-semibold text-white transition active:scale-95 disabled:bg-zinc-200 disabled:text-zinc-500 dark:bg-white dark:text-zinc-900 dark:disabled:bg-zinc-800"
        >
          {off ? "Unavailable" : "Charge here"}
        </button>
      </div>
    </div>
  );
});

function Fact({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="min-w-0">
      <span className="text-zinc-500 dark:text-zinc-400">{icon}</span>
      <p className="mt-1.5 truncate text-[15px] font-semibold leading-tight tabular-nums">{value}</p>
      <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">{label}</p>
    </div>
  );
}

function Info({ icon, text }: { icon: React.ReactNode; text: React.ReactNode }) {
  return (
    <p className="flex min-w-0 items-center gap-2">
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{text}</span>
    </p>
  );
}
