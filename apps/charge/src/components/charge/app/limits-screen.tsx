"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Users, Zap } from "lucide-react";
import { kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import type { ChargeAccount, Profile } from "@/lib/charge/driver";
import { phoneText } from "@/lib/charge/phone";
import { cn } from "@/lib/utils";
import { call } from "./api";
import { Banner, Card, Heading, Pill, Screen, TopBar } from "./kit";

// Limits (docs/CHARGE_APP_V5.md phase 6): the driver's own limits on charging from their wallet (today, this week, this month and, when
// switched on, overall) as bars with the share used and when each resets; what happens when a limit ends (stop, carry on from the wallet,
// or pay as you go); then the allowances a site registered for them and the family limits they charge within.

export type After = "stop" | "wallet" | "postpaid";

/** What happens when a limit ends, from the two settings behind it. */
export const afterOf = (p: Profile): After => (p.driver.after_limit === "stop" ? "stop" : p.driver.postpaid_on && p.mandate?.status === "active" ? "postpaid" : "wallet");

/** The share of a limit used, 0-100 (a limit of 0 counts as used up). */
export const usedPct = (used: number, total: number) => (total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 100);

const resetText = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export function PctBar({ label, used, total, reset, unit = kwhText }: { label: string; used: number; total: number; reset?: string | null; unit?: (n: number) => string }) {
  const pct = usedPct(used, total);
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-zinc-500">
          <b className={cn("font-semibold", pct >= 90 ? "text-amber-600" : "text-zinc-900 dark:text-zinc-100")}>{pct}%</b> · {unit(used)} of {unit(total)}
        </span>
      </div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
        <div className={cn("h-full rounded-full transition-all", pct >= 90 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${Math.max(2, pct)}%` }} />
      </div>
      {reset ? <p className="mt-1 text-[11px] text-zinc-500">Resets {resetText(reset)}</p> : null}
    </div>
  );
}

type Draft = { daily: string; weekly: string; monthly: string; total: string };

export function LimitsScreen({ account, profile }: { account: ChargeAccount; profile: Profile }) {
  const router = useRouter();
  const l = profile.limits;
  const u = profile.used;
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState<Draft>({
    daily: l.daily_kwh?.toString() ?? "",
    weekly: l.weekly_kwh?.toString() ?? "",
    monthly: l.monthly_kwh?.toString() ?? "",
    total: l.total_kwh?.toString() ?? "",
  });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  async function save(patch: Record<string, unknown>, ok: string) {
    setBusy(true);
    setError(null);
    const r = await call("/api/c/profile", patch);
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not save.");
    setNotice(ok);
    setEditing(false);
    router.refresh();
  }
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const saveDraft = () => {
    const vals = [draft.daily, draft.weekly, draft.monthly, draft.total].map(num);
    if (vals.some((v) => v !== null && (!Number.isFinite(v) || v <= 0))) return setError("A limit must be a number of kWh above 0, or left empty.");
    void save({ my_daily_kwh: vals[0], my_weekly_kwh: vals[1], my_monthly_kwh: vals[2], my_total_kwh: vals[3] }, "Limits saved.");
  };

  const after = afterOf(profile);
  const setAfter = (a: After) => {
    if (a === "postpaid" && profile.mandate?.status !== "active") return router.push("/wallet");
    void save(a === "stop" ? { after_limit: "stop" } : { after_limit: "wallet", postpaid_on: a === "postpaid" }, "Saved.");
  };
  const none = l.daily_kwh === null && l.weekly_kwh === null && l.monthly_kwh === null && (l.total_kwh === null || !l.use_overall);
  const fam = account.family;

  return (
    <Screen>
      <TopBar back="/" />
      <Heading title="Limits" sub="Your own budget on charging from your wallet, and the limits others set for you." />

      <div className="mt-3 space-y-2">
        {error ? <Banner tone="error">{error}</Banner> : null}
        {notice ? <Banner tone="good">{notice}</Banner> : null}
      </div>

      <Card className="mt-3">
        <div className="flex items-center justify-between">
          <p className="text-[15px] font-semibold">Your limits</p>
          <button type="button" onClick={() => setEditing(!editing)} className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600">
            <Pencil className="size-3.5" /> {editing ? "Close" : "Edit"}
          </button>
        </div>
        {editing ? (
          <div className="mt-3 space-y-3">
            {(
              [
                ["daily", "A day"],
                ["weekly", "A week"],
                ["monthly", "A month"],
                ["total", "Overall"],
              ] as [keyof Draft, string][]
            ).map(([k, label]) => (
              <label key={k} className="flex items-center justify-between gap-3">
                <span className="text-sm">{label}</span>
                <span className="flex items-center gap-2">
                  <input
                    inputMode="decimal"
                    value={draft[k]}
                    onChange={(e) => setDraft({ ...draft, [k]: e.target.value.replace(/[^\d.]/g, "") })}
                    placeholder="No limit"
                    className="h-10 w-28 rounded-xl bg-zinc-100 px-3 text-right text-[15px] tabular-nums outline-none focus:ring-2 focus:ring-emerald-500 dark:bg-zinc-800"
                  />
                  <span className="w-8 text-xs text-zinc-500">kWh</span>
                </span>
              </label>
            ))}
            <Pill busy={busy} onClick={saveDraft}>
              Save limits
            </Pill>
          </div>
        ) : none ? (
          <p className="mt-2 text-sm text-zinc-500">No limits set. Charges from your wallet go on until the car is full or the wallet runs out.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {l.daily_kwh !== null ? <PctBar label="Today" used={u.today} total={l.daily_kwh} reset={profile.resets.day} /> : null}
            {l.weekly_kwh !== null ? <PctBar label="This week" used={u.week} total={l.weekly_kwh} reset={profile.resets.week} /> : null}
            {l.monthly_kwh !== null ? <PctBar label="This month" used={u.month} total={l.monthly_kwh} reset={profile.resets.month} /> : null}
            {l.total_kwh !== null && l.use_overall ? <PctBar label={`Overall since ${new Date(l.total_from).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`} used={u.total} total={l.total_kwh} /> : null}
          </div>
        )}
        <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 dark:border-zinc-800">
          <span>
            <span className="block text-sm font-medium">Use overall limit</span>
            <span className="block text-[11px] text-zinc-500">{l.total_kwh !== null ? `${kwhText(l.total_kwh)} in all` : "Set an overall limit with Edit"}</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={l.use_overall}
            aria-label="Use overall limit"
            disabled={busy || l.total_kwh === null}
            onClick={() => void save({ use_overall: !l.use_overall, reset_total: !l.use_overall }, l.use_overall ? "Overall limit is off." : "Overall limit is on, counted from today.")}
            className={cn("relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40", l.use_overall ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700")}
          >
            <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition", l.use_overall ? "left-[22px]" : "left-0.5")} />
          </button>
        </div>
      </Card>

      <Card className="mt-3">
        <p className="text-[15px] font-semibold">When a limit ends</p>
        <p className="mt-0.5 text-xs text-zinc-500">For a site&apos;s registered allowance and your own limits.</p>
        <div className="mt-3 grid gap-2" role="radiogroup">
          {(
            [
              ["stop", "Stop charging", "The charger stops at the limit."],
              ["wallet", "Charge from my wallet", `Carries on from your wallet (${rupeeText(profile.wallet.balance)}).`],
              ["postpaid", "Pay as you go", profile.mandate?.status === "active" ? "Carries on even when the wallet is empty; collected the next day." : "Needs UPI AutoPay: set it up in Wallet."],
            ] as [After, string, string][]
          ).map(([k, t, d]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={after === k}
              disabled={busy}
              onClick={() => setAfter(k)}
              className={cn("flex items-start gap-3 rounded-2xl p-3 text-left ring-1 transition", after === k ? "bg-emerald-50 ring-emerald-500 dark:bg-emerald-950/40" : "ring-zinc-200 dark:ring-zinc-800")}
            >
              <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ring-2", after === k ? "ring-emerald-500" : "ring-zinc-300")}>
                {after === k ? <span className="size-2.5 rounded-full bg-emerald-500" /> : null}
              </span>
              <span>
                <span className="block text-sm font-medium">{t}</span>
                <span className="block text-xs text-zinc-500">{d}</span>
              </span>
            </button>
          ))}
        </div>
      </Card>

      {account.access.length > 0 ? (
        <section className="mt-5">
          <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-zinc-500">Registered at sites</h2>
          <div className="mt-2 space-y-2">
            {account.access.map((a) => (
              <Card key={a.site_id}>
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Zap className="size-4 text-emerald-500" /> {a.site_name}
                  {a.status !== "active" ? <span className="rounded-full bg-zinc-100 px-2 text-[11px] text-zinc-500 dark:bg-zinc-800">Paused</span> : null}
                </p>
                <div className="mt-3 space-y-3">
                  {a.daily_kwh !== null ? <PctBar label="Today" used={a.use?.used_today ?? 0} total={a.daily_kwh} /> : null}
                  {a.monthly_kwh !== null ? <PctBar label="This month" used={a.use?.used_month ?? 0} total={a.monthly_kwh} /> : null}
                  {a.daily_kwh === null && a.monthly_kwh === null ? <p className="text-sm text-zinc-500">No limit.</p> : null}
                </div>
                {a.billing === "statement" && a.price_per_kwh !== null ? <p className="mt-2 text-xs text-zinc-500">Billed by the site at {rupeeText(a.price_per_kwh)}/kWh.</p> : null}
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {fam ? (
        <section className="mt-5">
          <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-zinc-500">Family limits</h2>
          <Card className="mt-2">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Users className="size-4 text-emerald-500" /> On {fam.owner_phone ? phoneText(fam.owner_phone) : "the owner"}&apos;s account
            </p>
            <div className="mt-3 space-y-3">
              {fam.daily_kwh !== null ? <PctBar label="Today" used={fam.use.used_today} total={fam.use.today_allowance ?? fam.daily_kwh} /> : null}
              {fam.weekly_kwh !== null ? <PctBar label="This week" used={fam.use.used_week} total={fam.weekly_kwh} /> : null}
              {fam.monthly_kwh !== null ? <PctBar label="This month" used={fam.use.used_month} total={fam.monthly_kwh} /> : null}
              {fam.total_kwh !== null ? <PctBar label="Overall" used={fam.use.used_total} total={fam.total_kwh} /> : null}
              {fam.extra_kwh > 0 ? <PctBar label="Extra from the owner" used={fam.use.extra_used} total={fam.extra_kwh} /> : null}
              {fam.daily_kwh === null && fam.weekly_kwh === null && fam.monthly_kwh === null && fam.total_kwh === null ? <p className="text-sm text-zinc-500">No limit.</p> : null}
            </div>
            {fam.hours_from && fam.hours_to ? (
              <p className="mt-2 text-xs text-zinc-500">
                Charging hours {fam.hours_from.slice(0, 5)} to {fam.hours_to.slice(0, 5)}
                {fam.use.in_hours ? "" : " (outside them now)"}
              </p>
            ) : null}
          </Card>
        </section>
      ) : null}

      <Link href="/wallet" className="mt-5 block text-center text-sm font-medium text-emerald-600">
        Wallet and pay as you go
      </Link>
    </Screen>
  );
}
