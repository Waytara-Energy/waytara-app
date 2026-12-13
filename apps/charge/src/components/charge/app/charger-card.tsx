"use client";

import * as React from "react";
import { Gift, Navigation, PlugZap, Tag, Zap } from "lucide-react";
import { rupeeText } from "@waytara/charge/money";
import { kwText } from "@/lib/charge/board-types";
import type { FoundCharger } from "@/lib/charge/driver";
import { distanceText } from "@/lib/charge/route";
import { cn } from "@/lib/utils";

// A charger in the home carousel (signed out): the site and its state, the charger and where it is, power / distance / free kWh, the offer,
// and the price with "Charge here".

export type CardState = "free" | "busy" | "off";

export const cardState = (c: FoundCharger): CardState => (c.availability === "offline" ? "off" : c.availability === "in_use" || c.availability === "yours" || c.busy ? "busy" : "free");

const STATE = {
  free: { text: "Available", cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300", dot: "bg-emerald-500" },
  busy: { text: "In use", cls: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300", dot: "bg-amber-500" },
  off: { text: "Out of service", cls: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400", dot: "bg-zinc-400" },
};

export const ChargerCard = React.forwardRef<HTMLDivElement, { c: FoundCharger; active?: boolean; onCharge: () => void; onSelect?: () => void }>(function ChargerCard(
  { c, active, onCharge, onSelect },
  ref,
) {
  const st = STATE[cardState(c)];
  const discounted = c.discount_pct !== null && c.discount_pct > 0 && c.price_per_kwh !== null && c.price_now !== null && c.price_now < c.price_per_kwh;
  const dc = c.rated_kw !== null && c.rated_kw >= 25;
  // the discount, unless the site's offer already says it
  const saysPct = !!c.offer && new RegExp(`${c.discount_pct}\\s*%`).test(c.offer);
  const offer = [discounted && !saysPct ? `${c.discount_pct} % off` : null, c.offer].filter(Boolean).join(" · ");
  const off = cardState(c) === "off";
  return (
    <div
      ref={ref}
      data-id={c.id}
      onClick={onSelect}
      className={cn(
        "w-[86%] max-w-[340px] shrink-0 snap-center rounded-[28px] bg-white p-4 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.25)] ring-1 ring-black/5 transition dark:bg-zinc-900 dark:ring-white/10",
        active && "ring-2 ring-emerald-500 dark:ring-emerald-500",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[17px] font-semibold leading-tight">{c.site_name}</p>
          <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">{[c.label, c.address].filter(Boolean).join(" · ")}</p>
        </div>
        <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold", st.cls)}>
          <span className={cn("size-1.5 rounded-full", st.dot)} />
          {st.text}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Fact icon={<Zap className="size-4" />} value={c.rated_kw !== null ? kwText(c.rated_kw) : "—"} label={dc ? "DC fast" : "AC"} />
        <Fact icon={<Navigation className="size-4" />} value={c.distance_km !== null ? distanceText(c.distance_km * 1000) : "—"} label={c.distance_km !== null ? "away" : "location off"} />
        {c.free_kwh_day !== null ? (
          <Fact icon={<Gift className="size-4" />} value={`${c.free_kwh_day} kWh`} label="free a day" />
        ) : (
          <Fact icon={<PlugZap className="size-4" />} value={off ? "Offline" : cardState(c) === "busy" ? "Busy" : "Ready"} label="charger" />
        )}
      </div>

      <p className={cn("mt-2.5 flex min-h-[18px] items-center gap-1 truncate text-xs font-medium", offer ? "text-emerald-700 dark:text-emerald-400" : "text-transparent")}>
        {offer ? <Tag className="size-3.5 shrink-0" /> : null}
        <span className="truncate">{offer || "."}</span>
      </p>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
        <p className="min-w-0 leading-none">
          {c.price_now !== null ? (
            <>
              {discounted ? <s className="mr-1.5 text-sm text-zinc-400">{rupeeText(c.price_per_kwh!)}</s> : null}
              <span className="text-[26px] font-semibold tracking-tight tabular-nums">{rupeeText(c.price_now)}</span>
              <span className="ml-0.5 text-sm text-zinc-500">/kWh</span>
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
          className="inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-zinc-900 px-5 text-[15px] font-medium text-white transition active:scale-95 disabled:bg-zinc-200 disabled:text-zinc-500 dark:bg-white dark:text-zinc-900 dark:disabled:bg-zinc-800"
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
      <span className="text-zinc-400 dark:text-zinc-500">{icon}</span>
      <p className="mt-1 truncate text-[15px] font-semibold leading-tight tabular-nums">{value}</p>
      <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{label}</p>
    </div>
  );
}
