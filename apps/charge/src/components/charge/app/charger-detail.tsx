"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, ArrowLeft, BadgeCheck, Clock3, Coins, Gift, Lock, MapPin, Megaphone, Navigation, Plug, PlugZap, Star, Tag, Wrench } from "lucide-react";
import { kwhText, offText, whenLine } from "@/lib/ev";
import { cn } from "@/lib/utils";
import { rupeeText } from "@waytara/charge/money";
import type { PublicReview } from "@waytara/charge/feedback";
import { codeText, MOUNT_TEXT, plugOf, plugText } from "@waytara/charge/place";
import { DOWN_TEXT } from "@waytara/charge/status";
import { kwText } from "@/lib/charge/board-types";
import type { ChargeHistory, FoundCharger } from "@/lib/charge/driver";
import { registeredNote, registeredTitle } from "@/lib/charge/registered";
import { distanceText, durationText, googleMapsUrl, type Route } from "@/lib/charge/route";
import { chargeCost } from "./history-model";
import { priceLine } from "./found-row";
import { Card, Pill } from "./kit";
import { cashbackText, Facilities, OpenLine, Photos } from "./place";
import { MapView, useMyPosition } from "./map-view";

export function ChargerDetail({ c, past, payments, signedIn, reviews }: { c: FoundCharger; past: ChargeHistory["charges"]; payments: ChargeHistory["payments"]; signedIn: boolean; reviews: PublicReview[] }) {
  const router = useRouter();
  const { me } = useMyPosition();
  const [route, setRoute] = React.useState<Route | null>(null);
  const at = c.latitude !== null && c.longitude !== null ? { lat: c.latitude, lng: c.longitude } : null;

  React.useEffect(() => {
    if (!me || !at) return;
    void fetch(`/api/c/route?from_lat=${me.lat}&from_lng=${me.lng}&to_lat=${at.lat}&to_lng=${at.lng}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((r: Route | null) => setRoute(r))
      .catch(() => {});
    // the charger does not move
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  const [now] = React.useState(() => Date.now());
  const off = c.availability === "offline";
  const back = whenLine(c.status, now);
  const [all, setAll] = React.useState(false);
  const place = c.place ?? null;
  const cashback = cashbackText(place, c.id);
  const plug = c.info && plugText(c.info) ? `${plugOf(c.info.plug)!.current}, ${plugText(c.info)}` : null;
  const own = registeredTitle(c);
  const note = registeredNote(c);
  const gst = !own && place?.gst_pct && c.price_now !== null ? `incl. ${place.gst_pct}% GST` : null;
  const discounted = !own && (c.discount_pct ?? 0) > 0 && c.price_per_kwh !== null && c.price_now !== null && c.price_now < c.price_per_kwh;

  return (
    <div className="min-h-dvh bg-zinc-100 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <div className="relative mx-auto h-[42dvh] max-w-md overflow-hidden">
        {at ? (
          <MapView pins={[{ id: c.id, lat: at.lat, lng: at.lng, tone: off ? "off" : c.busy ? "busy" : "free", label: c.label }]} me={me} center={route ? null : at} route={route?.line ?? null} selected={c.id} />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-zinc-500">No location for this charger yet</div>
        )}
        <button type="button" onClick={() => router.back()} aria-label="Back" className="absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 inline-flex size-11 items-center justify-center rounded-full bg-white shadow-md dark:bg-zinc-900">
          <ArrowLeft className="size-5" />
        </button>
      </div>

      <div className="relative z-10 mx-auto -mt-6 max-w-md rounded-t-[28px] bg-zinc-100 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 dark:bg-zinc-950">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-[24px] font-semibold leading-tight tracking-tight">{c.label}</h1>
            <p className="mt-0.5 truncate text-sm text-zinc-500">
              {c.private ? <Lock className="mr-1 inline size-3.5 -translate-y-px" aria-label="Private" /> : null}
              {[c.site_name, c.address].filter(Boolean).join(" · ")}
            </p>
          </div>
          <span
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-xs font-medium",
              off ? "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300" : c.busy ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700",
            )}
          >
            {off ? offText(c.status) : c.busy ? "In use" : "Available"}
          </span>
        </div>

        {back || c.status?.update ? (
          <Card className="mt-3 space-y-2">
            {back ? (
              <p className="flex items-start gap-2 text-sm">
                {c.status?.down ? <Wrench className="mt-0.5 size-4 shrink-0 text-amber-500" /> : <CalendarClock className="mt-0.5 size-4 shrink-0 text-amber-500" />} {back}
              </p>
            ) : null}
            {c.status?.update ? (
              <p className="flex items-start gap-2 text-sm">
                <Megaphone className="mt-0.5 size-4 shrink-0 text-amber-500" /> {c.status.update}
              </p>
            ) : null}
          </Card>
        ) : null}

        {route?.meters ? (
          <p className="mt-3 flex items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-300">
            <Navigation className="size-4 text-emerald-500" />
            {distanceText(route.meters)}
            {route.seconds ? ` · about ${durationText(route.seconds)} by car` : route.road ? "" : " away"}
          </p>
        ) : null}

        <Photos place={place} site={c.site_name} />

        <div className="mt-4 grid grid-cols-3 gap-2">
          <Card className="p-3.5">
            <p className="text-lg font-semibold">{c.rated_kw !== null ? kwText(c.rated_kw) : "Not listed"}</p>
            <p className="text-[11px] text-zinc-500">Power</p>
          </Card>
          <Card className="col-span-2 p-3.5">
            <p className="text-lg font-semibold">
              {discounted ? <s className="mr-1.5 text-sm font-normal text-zinc-400">{rupeeText(c.price_per_kwh!)}</s> : null}
              {priceLine(c)}
            </p>
            <p className="text-[11px] text-zinc-500">{[own ? "For your number" : discounted ? `${c.discount_pct}% off` : "Price", gst].filter(Boolean).join(" · ")}</p>
          </Card>
        </div>

        {c.info && (plug || c.info.code) ? (
          <Card className="mt-2">
            <p className="flex items-start gap-2 text-sm">
              <Plug className="mt-0.5 size-4 shrink-0 text-zinc-400" />
              <span>
                {plug ? [plug, c.info.mount ? MOUNT_TEXT[c.info.mount] : null].filter(Boolean).join(" · ") : null}
                {c.info.code ? <span className={cn("text-zinc-500", plug && "block")}>Charger number {codeText(c.info.code)}</span> : null}
              </span>
            </p>
          </Card>
        ) : null}

        {note || c.offer || cashback || (c.free_kwh_day ?? 0) > 0 ? (
          <Card className="mt-2 space-y-2">
            {note ? (
              <p className="flex items-center gap-2 text-sm">
                <BadgeCheck className="size-4 shrink-0 text-emerald-500" /> {note}
              </p>
            ) : null}
            {c.offer ? (
              <p className="flex items-center gap-2 text-sm">
                <Tag className="size-4 text-emerald-500" /> {c.offer}
              </p>
            ) : null}
            {cashback ? (
              <p className="flex items-center gap-2 text-sm">
                <Coins className="size-4 text-emerald-500" /> {cashback}
              </p>
            ) : null}
            {(c.free_kwh_day ?? 0) > 0 ? (
              <p className="flex items-center gap-2 text-sm">
                <Gift className="size-4 text-emerald-500" /> {kwhText(c.free_kwh_day)} free every day for signed-in drivers
              </p>
            ) : null}
          </Card>
        ) : null}

        {place ? (
          <Card className="mt-2 space-y-3">
            <OpenLine place={place} />
            {place.note ? (
              <p className="flex items-start gap-2 text-sm">
                <MapPin className="mt-0.5 size-4 shrink-0 text-zinc-400" /> {place.note}
              </p>
            ) : null}
            <Facilities place={place} />
          </Card>
        ) : null}

        {c.rating || reviews.length ? (
          <section className="mt-5">
            <h2 className="flex items-center gap-1.5 px-1 text-xs font-medium tracking-wider text-zinc-500 uppercase">
              Ratings
              {c.rating ? (
                <span className="inline-flex items-center gap-1 text-zinc-700 normal-case dark:text-zinc-300">
                  <Star className="size-3.5 fill-amber-400 text-amber-400" /> {c.rating.avg.toFixed(1)} ({c.rating.count})
                </span>
              ) : null}
            </h2>
            <div className="mt-2 space-y-2">
              {reviews.slice(0, all ? undefined : 3).map((r, i) => (
                <Card key={i} className="space-y-1.5 text-sm">
                  <p className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                    <span>
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">{r.name}</span> · {new Date(r.at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                    </span>
                    <span className="inline-flex items-center gap-1" aria-label={`${r.stars} of 5 stars`}>
                      <Star className="size-3.5 fill-amber-400 text-amber-400" /> {r.stars}
                    </span>
                  </p>
                  <p className="break-words whitespace-pre-wrap">{r.text}</p>
                  {r.reply ? <p className="border-l-2 border-zinc-200 pl-3 break-words whitespace-pre-wrap text-zinc-500 dark:border-zinc-700">The site: {r.reply}</p> : null}
                </Card>
              ))}
              {reviews.length > 3 && !all ? (
                <button type="button" onClick={() => setAll(true)} className="h-11 w-full rounded-full text-sm font-medium text-zinc-600 dark:text-zinc-300">
                  Show all {reviews.length} reviews
                </button>
              ) : null}
            </div>
          </section>
        ) : null}

        {past.length > 0 ? (
          <section className="mt-5">
            <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-zinc-500">Your charges here</h2>
            <div className="mt-2 space-y-2">
              {past.map((p) => {
                const cost = chargeCost(p, payments);
                return (
                  <Link key={p.id} href={`/history/${p.id}`} className="flex items-center justify-between rounded-3xl bg-white p-3.5 dark:bg-zinc-900">
                    <span className="flex items-center gap-2 text-sm">
                      <Clock3 className="size-4 text-zinc-400" />
                      {new Date(p.started_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}
                    </span>
                    <span className="text-sm tabular-nums">
                      {kwhText(p.kwh)} · {cost !== null ? rupeeText(cost) : "Free"}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}

        <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
          {at ? (
            <a href={googleMapsUrl(at.lat, at.lng)} target="_blank" rel="noopener" className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-white px-5 text-[15px] font-medium ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
              <Navigation className="size-4" /> Directions
            </a>
          ) : null}
          {c.status?.down ? (
            <Pill disabled className={at ? "" : "col-span-2"}>
              {DOWN_TEXT[c.status.down]}
            </Pill>
          ) : (
            <Link href={`/c/${c.id}`} className={at ? "" : "col-span-2"}>
              <Pill>
                <PlugZap className="size-4" /> {signedIn ? "Charge here" : "Sign in and charge"}
              </Pill>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
