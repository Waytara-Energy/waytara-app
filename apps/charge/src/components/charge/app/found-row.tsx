"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronRight, Lock, PlugZap, Tag } from "lucide-react";
import { rupeeText } from "@waytara/charge/money";
import { backText } from "@waytara/charge/status";
import { kwText } from "@/lib/charge/board-types";
import type { FoundCharger } from "@/lib/charge/driver";
import { registeredNote, registeredTitle } from "@/lib/charge/registered";
import { distanceText } from "@/lib/charge/route";
import { offText } from "@/lib/ev";
import { cn } from "@/lib/utils";

// A charger in the home sheet and on the search page: name and site, distance, power, price (struck through when discounted) or Free,
// the offer, and whether it is free now.

export const priceLine = (c: FoundCharger) =>
  registeredTitle(c) ?? (c.price_now !== null ? `${rupeeText(c.price_now)}/kWh` : c.free_kwh_day !== null ? `${c.free_kwh_day} kWh free a day` : "Registered numbers");

export function FoundRow({ c, href, active, onOpen }: { c: FoundCharger; href: string; active?: boolean; onOpen?: () => void }) {
  const note = registeredNote(c);
  const [now] = React.useState(() => Date.now());
  const discounted = !registeredTitle(c) && c.discount_pct !== null && c.discount_pct > 0 && c.price_per_kwh !== null && c.price_now !== null && c.price_now < c.price_per_kwh;
  return (
    <Link
      href={href}
      onClick={
        onOpen
          ? (e) => {
              e.preventDefault();
              onOpen();
            }
          : undefined
      }
      className={cn("flex items-center gap-3 rounded-3xl bg-white p-3 transition active:scale-[0.99] dark:bg-zinc-900", active && "ring-2 ring-emerald-500")}
    >
      <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl", c.busy ? "bg-amber-50 text-amber-600 dark:bg-amber-950/50" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400")}>
        <PlugZap className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">
          {c.private ? <Lock className="mr-1 inline size-3.5 -translate-y-px text-zinc-400" aria-label="Private" /> : null}
          {c.site_name} · {c.label}
        </span>
        <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
          {[c.distance_km !== null ? distanceText(c.distance_km * 1000) : null, c.rated_kw !== null ? kwText(c.rated_kw) : null].filter(Boolean).join(" · ")}
          {c.distance_km !== null || c.rated_kw !== null ? " · " : ""}
          {discounted ? <s className="mr-1 text-zinc-400">{rupeeText(c.price_per_kwh!)}</s> : null}
          <span className={discounted ? "font-medium text-emerald-600 dark:text-emerald-400" : undefined}>{priceLine(c)}</span>
        </span>
        {c.status?.down || c.status?.update ? (
          <span className="mt-0.5 line-clamp-2 text-xs text-amber-700 dark:text-amber-400">{[c.status.down ? backText(c.status.back, now) : null, c.status.update].filter(Boolean).join(" · ")}</span>
        ) : null}
        {note ? <span className="mt-0.5 block truncate text-xs text-emerald-700 dark:text-emerald-400">{note}</span> : null}
        {c.offer ? (
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Tag className="size-3" /> {c.offer}
          </span>
        ) : null}
      </span>
      <span
        className={cn(
          "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium",
          c.availability === "offline"
            ? "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
            : c.busy || c.availability === "in_use"
              ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
              : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
        )}
      >
        {c.availability === "offline" ? offText(c.status) : c.busy || c.availability === "in_use" ? "In use" : "Available"}
      </span>
      <ChevronRight className="size-4 shrink-0 text-zinc-300 dark:text-zinc-600" />
    </Link>
  );
}

/** Chargers near a point (or all, by name): public ones and the driver's own, from /api/c/find. */
export async function fetchFound(me: { lat: number; lng: number } | null, q = ""): Promise<FoundCharger[] | null> {
  const p = new URLSearchParams();
  if (me) {
    p.set("lat", me.lat.toFixed(5));
    p.set("lng", me.lng.toFixed(5));
  }
  if (q) p.set("q", q);
  try {
    const r = await fetch(`/api/c/find?${p}`, { cache: "no-store" });
    if (!r.ok) return null;
    return ((await r.json()) as { chargers: FoundCharger[] }).chargers;
  } catch {
    return null;
  }
}
