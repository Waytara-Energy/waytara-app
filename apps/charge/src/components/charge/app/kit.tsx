"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { kwhText } from "@/lib/ev";

// The driver app's building blocks (docs/CHARGE_APP_V4.md): a full-height screen in light grey (near-black in dark mode), the top bar with
// "WayTara Charge" in the middle, round icon buttons, white rounded cards and the black pill button.

/** A whole screen. `fit` keeps it to one phone screen (the inside scrolls if it must); otherwise the page scrolls. */
export function Screen({ children, fit, className }: { children: React.ReactNode; fit?: boolean; className?: string }) {
  return (
    <div className={cn("bg-zinc-100 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50", fit ? "h-dvh overflow-hidden" : "min-h-dvh")}>
      <div
        className={cn(
          "mx-auto flex w-full max-w-md flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]",
          fit ? "h-full" : "min-h-dvh",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * The top bar: a back button on the left and "WayTara Charge" in the middle; with icon buttons on the right (the app's main screens) the name
 * moves to the left so the buttons fit a small phone.
 */
export function TopBar({ back, right }: { back?: string | (() => void); right?: React.ReactNode }) {
  const backEl =
    typeof back === "string" ? (
      <RoundLink href={back} label="Back">
        <ArrowLeft className="size-5" />
      </RoundLink>
    ) : back ? (
      <RoundButton onClick={back} label="Back">
        <ArrowLeft className="size-5" />
      </RoundButton>
    ) : null;
  if (right)
    return (
      <header className="flex h-12 shrink-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {backEl}
          <Brand />
        </div>
        <div className="flex items-center gap-1.5">{right}</div>
      </header>
    );
  return (
    <header className="relative flex h-12 shrink-0 items-center">
      <div className="flex min-w-11 items-center">{backEl}</div>
      <Brand className="pointer-events-none absolute left-1/2 -translate-x-1/2" />
    </header>
  );
}

export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-1.5", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logo.png" alt="WayTara" className="h-5 w-auto dark:brightness-0 dark:invert" />
      <span className="text-[15px] font-semibold tracking-tight">Charge</span>
    </span>
  );
}

const roundCls =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-zinc-200/70 transition active:scale-95 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-800";

export function RoundButton({ label, onClick, children, className, badge }: { label: string; onClick?: () => void; children: React.ReactNode; className?: string; badge?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={cn(roundCls, "relative", className)}>
      {children}
      {badge ? <span className="absolute right-2 top-2 size-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-zinc-900" /> : null}
    </button>
  );
}

export function RoundLink({ label, href, children, className }: { label: string; href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} aria-label={label} title={label} className={cn(roundCls, className)}>
      {children}
    </Link>
  );
}

export function Card({ children, className, as: As = "section" }: { children: React.ReactNode; className?: string; as?: "section" | "div" | "li" }) {
  return <As className={cn("rounded-3xl bg-white p-4 dark:bg-zinc-900", className)}>{children}</As>;
}

/** The black pill button (white in dark mode). */
export function Pill({
  children,
  onClick,
  disabled,
  busy,
  type = "button",
  tone = "dark",
  className,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  busy?: boolean;
  type?: "button" | "submit";
  tone?: "dark" | "danger" | "light";
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      className={cn(
        "inline-flex h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-[15px] font-medium transition active:scale-[0.99] disabled:cursor-not-allowed",
        tone === "dark" && "bg-zinc-900 text-white disabled:bg-zinc-300 disabled:text-zinc-500 dark:bg-white dark:text-zinc-900 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500",
        tone === "danger" && "bg-red-600 text-white disabled:opacity-60",
        tone === "light" && "bg-white text-zinc-900 ring-1 ring-zinc-200 disabled:opacity-60 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-800",
        className,
      )}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex flex-1 items-center justify-center py-16 text-zinc-400">
      <Loader2 className="size-6 animate-spin" aria-label={label} />
    </div>
  );
}

/** A short message line: good (green), warn (amber) or error (red). */
export function Banner({ tone, children }: { tone: "good" | "warn" | "error" | "plain"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : undefined}
      className={cn(
        "rounded-2xl px-4 py-3 text-sm",
        tone === "good" && "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
        tone === "warn" && "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
        tone === "error" && "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
        tone === "plain" && "bg-white text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300",
      )}
    >
      {children}
    </p>
  );
}

export function Heading({ title, sub, className }: { title: string; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mt-5", className)}>
      <h1 className="text-[26px] font-semibold leading-tight tracking-tight">{title}</h1>
      {sub ? <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">{sub}</p> : null}
    </div>
  );
}

/** A limit as a bar: what is left of it, amber once 90 % is used (like a usage meter). */
export function LimitBar({ label, used, total }: { label: string; used: number; total: number }) {
  const share = total > 0 ? Math.min(1, used / total) : 1;
  return (
    <div>
      <div className="flex justify-between text-xs">
        <span className="text-zinc-500">{label}</span>
        <span className="tabular-nums">
          {kwhText(Math.max(0, total - used))} left of {kwhText(total)}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
        <div className={cn("h-full rounded-full", share >= 0.9 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${Math.max(2, share * 100)}%` }} />
      </div>
    </div>
  );
}
