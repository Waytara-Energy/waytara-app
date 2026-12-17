"use client";

import { Accessibility, Bath, Camera, Clock3, Coffee, CookingPot, CreditCard, Droplets, ParkingCircle, ShieldCheck, ShoppingBag, Sofa, ToyBrick, Wifi, Wind, type LucideIcon } from "lucide-react";
import { facilitiesOf, photoUrl, weekText, type FacilityId } from "@waytara/charge/place";
import { rupeeText } from "@waytara/charge/money";
import type { SitePlace } from "@/lib/charge/driver";

// What a site offers while the car charges: facilities, opening hours and cashback, as its owner set them.

const ICON: Record<FacilityId, LucideIcon> = {
  restroom: Bath,
  cafe: Coffee,
  food: CookingPot,
  drinking_water: Droplets,
  rest_area: Sofa,
  wifi: Wifi,
  parking: ParkingCircle,
  shop: ShoppingBag,
  air: Wind,
  cctv: Camera,
  security: ShieldCheck,
  wheelchair: Accessibility,
  play_area: ToyBrick,
  atm: CreditCard,
};

/** "5% cashback, up to ₹25", or null */
export function cashbackText(place: SitePlace | null, charger: string): string | null {
  const b = place?.cashback?.[charger];
  return b ? `${Number(b.pct)}% cashback${b.max ? `, up to ${rupeeText(Number(b.max))}` : ""}` : null;
}

export function Facilities({ place }: { place: SitePlace }) {
  const list = facilitiesOf(place.facilities);
  if (list.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2.5" aria-label="Facilities">
      {list.map((f) => {
        const Icon = ICON[f.id];
        return (
          <li key={f.id} className="flex items-center gap-1.5 text-sm">
            <Icon className="size-4 text-zinc-400" strokeWidth={1.8} /> {f.label}
          </li>
        );
      })}
    </ul>
  );
}

export function OpenLine({ place }: { place: SitePlace }) {
  return (
    <p className="flex items-center gap-2 text-sm">
      <Clock3 className="size-4 text-zinc-400" />
      {place.open_now ? (
        weekText(place)
      ) : (
        <span>
          <span className="font-medium text-amber-700 dark:text-amber-400">Closed now</span> · {weekText(place).replace(/^O/, "o")}
        </span>
      )}
    </p>
  );
}

/** The station's pictures in one row to swipe through; nothing when there are none. */
export function Photos({ place, site }: { place: SitePlace | null; site: string }) {
  const list = place?.photos ?? [];
  if (list.length === 0) return null;
  return (
    <ul className="-mx-4 mt-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 [scrollbar-width:none]" aria-label="Photos">
      {list.map((p, i) => (
        <li key={p} className="w-[78%] shrink-0 snap-center first:snap-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl(process.env.NEXT_PUBLIC_SUPABASE_URL, p)} alt={`${site}, photo ${i + 1}`} loading="lazy" className="aspect-[4/3] w-full rounded-3xl bg-zinc-200 object-cover dark:bg-zinc-800" />
        </li>
      ))}
    </ul>
  );
}
