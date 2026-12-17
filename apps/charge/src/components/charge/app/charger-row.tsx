"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronRight, PlugZap, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { rupeeText } from "@waytara/charge/money";
import { backText } from "@waytara/charge/status";
import { offText } from "@/lib/ev";
import { kwText, minutesChip, type BoardCharger } from "@/lib/charge/board-types";

// One charger in a list: name, rated power and price (or "Registered numbers"), and its state on the right (Available, In use with the time
// left in a round chip, Offline). Signed in, a charger this driver cannot use is dimmed.

export function usable(c: BoardCharger): boolean {
  return c.mine !== null && (c.mine.access || c.mine.free || c.mine.pay || c.mine.family || (c.mine.wallet !== null && c.mine.price !== null && c.mine.wallet >= c.mine.price * 0.5));
}

function tariff(c: BoardCharger): string {
  if (c.mine?.access) return c.mine.pay && c.mine.price !== null ? `Your limit · then ${rupeeText(c.mine.price)}/kWh` : "Your limit";
  if (c.mine?.wallet && c.mine.price && c.mine.wallet >= c.mine.price * 0.5) return `${rupeeText(c.mine.wallet)} in your wallet`;
  if (c.mine?.family) return "Family account";
  if (c.mine?.free && c.freeKwhDay !== null) return `${c.freeKwhDay} kWh free a day`;
  if (c.mine?.pay && c.mine.price !== null) return `${rupeeText(c.mine.price)}/kWh`;
  if (c.mine) return "Not open to your number";
  if (c.public && c.price !== null) return `${rupeeText(c.price)}/kWh`;
  if (c.freeKwhDay !== null) return `${c.freeKwhDay} kWh free a day`;
  return "Registered numbers";
}

export function ChargerRow({ c, href, focused }: { c: BoardCharger; href?: string; focused?: boolean }) {
  const [now] = React.useState(() => Date.now());
  const words = [c.status?.down ? backText(c.status.back, now) : null, c.status?.update].filter(Boolean).join(" · ");
  const dim = c.mine !== null && !usable(c);
  const body = (
    <>
      <span
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-2xl",
          c.availability === "offline" ? "bg-zinc-100 text-zinc-400 dark:bg-zinc-800" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
        )}
      >
        {c.availability === "yours" ? <Zap className="size-5" /> : <PlugZap className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{c.label}</span>
        <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
          {[c.ratedKw !== null ? kwText(c.ratedKw) : null, tariff(c)].filter(Boolean).join(" · ")}
        </span>
        {words ? <span className="mt-0.5 line-clamp-2 text-xs text-amber-700 dark:text-amber-400">{words}</span> : null}
      </span>
      <State c={c} />
      {href ? <ChevronRight className="size-4 shrink-0 text-zinc-300 dark:text-zinc-600" /> : null}
    </>
  );
  const cls = cn(
    "flex items-center gap-3 rounded-3xl bg-white p-3 pr-3.5 transition dark:bg-zinc-900",
    focused && "ring-2 ring-zinc-900 dark:ring-white",
    dim && "opacity-55",
    href && "active:scale-[0.99]",
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function State({ c }: { c: BoardCharger }) {
  const r = c.running;
  if ((c.availability === "in_use" || c.availability === "yours") && r?.minutesLeft !== null && r?.minutesLeft !== undefined) {
    return (
      <span className="flex shrink-0 flex-col items-center">
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums",
            c.availability === "yours" ? "bg-emerald-500 text-white" : "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100",
          )}
        >
          {minutesChip(r.minutesLeft)}
        </span>
        <span className="mt-0.5 text-[10px] text-zinc-500">{c.availability === "yours" ? "yours" : "in use"}</span>
      </span>
    );
  }
  const map = {
    free: ["Available", "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300", "bg-emerald-500"],
    plugged: ["Car plugged in", "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300", "bg-sky-500"],
    in_use: ["In use", "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300", "bg-amber-500"],
    yours: ["Charging", "bg-emerald-500 text-white", "bg-white"],
    offline: [offText(c.status), "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400", "bg-zinc-400"],
  } as const;
  const [text, cls, dot] = map[c.availability];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", cls)}>
      <span className={cn("size-1.5 rounded-full", dot)} />
      {text}
    </span>
  );
}
