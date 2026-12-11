"use client";

import * as React from "react";
import Link from "next/link";
import { History, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

// Pieces every driver page uses (charge.waytaraenergy.com): the page frame, a message box and JSON calls to /api/c/*.

export async function call<T = Record<string, unknown>>(path: string, body?: unknown): Promise<{ ok: boolean; status: number; data: T & { error?: string; signedOut?: boolean } }> {
  try {
    const res = await fetch(path, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string; signedOut?: boolean };
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Could not reach WayTara. Check your connection and try again." } as T & { error?: string } };
  }
}

export function Frame({ title, eyebrow, signedIn, onSignOut, children }: { title: string; eyebrow?: string; signedIn?: boolean; onSignOut?: () => void; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-theme-bg">
      <main className="mx-auto max-w-md px-5 pb-16 pt-5">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo.png" alt="WayTara" className="h-6 w-auto" />
            <span className="text-xs font-medium uppercase tracking-wider text-theme-muted">Charge</span>
          </Link>
          {signedIn ? (
            <div className="flex items-center gap-1">
              <Link href="/" className="inline-flex size-9 items-center justify-center rounded-full text-theme-secondary hover:bg-theme-surface" aria-label="My charges" title="My charges">
                <History className="size-4.5" />
              </Link>
              {onSignOut ? (
                <button type="button" onClick={onSignOut} className="inline-flex size-9 items-center justify-center rounded-full text-theme-secondary hover:bg-theme-surface" aria-label="Sign out" title="Sign out">
                  <LogOut className="size-4.5" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        {eyebrow ? <p className="mt-6 text-xs uppercase tracking-wider text-theme-muted">{eyebrow}</p> : <div className="mt-6" />}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-theme-primary">{title}</h1>
        {children}
        <footer className="mt-12 text-center text-xs text-theme-muted">EV charging by WayTara Energy</footer>
      </main>
    </div>
  );
}

export function Note({ title, body, tone = "plain", children }: { title: string; body?: string; tone?: "plain" | "warn" | "good"; children?: React.ReactNode }) {
  return (
    <section
      className={cn(
        "mt-5 rounded-2xl border p-4",
        tone === "warn" ? "border-amber-300/60 bg-amber-50 dark:bg-amber-950/30" : tone === "good" ? "border-emerald-300/60 bg-emerald-50 dark:bg-emerald-950/30" : "border-theme-border bg-theme-surface",
      )}
    >
      <h2 className="font-semibold text-theme-primary">{title}</h2>
      {body ? <p className="mt-1 text-sm leading-relaxed text-theme-secondary">{body}</p> : null}
      {children}
    </section>
  );
}

export function useSignOut(after: () => void) {
  return React.useCallback(async () => {
    await call("/api/c/sign-out", {});
    after();
  }, [after]);
}
