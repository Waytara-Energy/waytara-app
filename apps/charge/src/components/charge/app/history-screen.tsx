"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Receipt, ScanLine, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { durationText, kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import type { ChargeHistory } from "@/lib/charge/driver";
import { Card, Heading, Screen, TopBar } from "./kit";
import { InstallHint } from "./install-hint";
import { billText, chargeBill, chargeCost, dateTimeText, dayText, methodText, paymentState, SOURCE_TEXT, timeText, type HistCharge, type HistPayment } from "./history-model";

// Every charge (newest first, by day) with what it cost; tapping one opens its full record and PDF. Payments that never became a charge
// (ready to use, not paid, a test) are listed under them.

export type AccountTotals = { charges: number; kwh: number; month_charges: number; month_kwh: number } | null;

export function HistoryScreen({ h, totals = null }: { h: ChargeHistory; totals?: AccountTotals }) {
  const [range, setRange] = React.useState<"all" | "month">("all");
  const days = new Map<string, HistCharge[]>();
  for (const c of h.charges) {
    const k = dayText(c.started_at);
    days.set(k, [...(days.get(k) ?? []), c]);
  }
  const linked = new Set(h.charges.map((c) => c.payment_id).filter(Boolean));
  const loose = h.payments.filter((p) => !linked.has(p.id));

  return (
    <Screen>
      <TopBar back="/" />
      <Heading title="My charges" sub={`${h.charges.length} charge${h.charges.length === 1 ? "" : "s"} · payments and PDFs`} />
      {h.charges.length > 0 ? (
        <div className="mt-4">
          <Totals history={h} totals={totals} range={range} onRange={setRange} />
        </div>
      ) : null}
      {h.charges.length === 0 ? (
        <Card className="mt-5 text-center">
          <ScanLine className="mx-auto size-8 text-zinc-400" />
          <p className="mt-2 font-semibold">No charges yet</p>
          <p className="mt-1 text-sm text-zinc-500">Your charges show up here with what they cost.</p>
        </Card>
      ) : (
        [...days.entries()].map(([day, list]) => (
          <section key={day} className="mt-5">
            <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-zinc-500">{day}</h2>
            <div className="mt-2 space-y-2">
              {list.map((c) => (
                <ChargeRow key={c.id} c={c} payments={h.payments} />
              ))}
            </div>
          </section>
        ))
      )}
      {loose.length ? (
        <section className="mt-6">
          <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-zinc-500">Other payments</h2>
          <div className="mt-2 space-y-2">
            {loose.map((p) => (
              <PaymentCard key={p.id} p={p} />
            ))}
          </div>
        </section>
      ) : null}
      <InstallHint />
    </Screen>
  );
}

function Totals({ history, totals, range, onRange }: { history: ChargeHistory; totals: AccountTotals; range: "all" | "month"; onRange: (r: "all" | "month") => void }) {
  // the account's own totals when the server has them, otherwise counted from the charges in the history
  const month = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
  const inMonth = history.charges.filter((c) => new Date(c.started_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7) === month);
  const set = range === "month" ? inMonth : history.charges;
  const charges = totals ? (range === "month" ? totals.month_charges : totals.charges) : set.length;
  const kwh = totals ? (range === "month" ? totals.month_kwh : totals.kwh) : set.reduce((s, c) => s + (c.kwh ?? 0), 0);
  const spent = set.reduce((s, c) => s + (chargeCost(c, history.payments) ?? 0), 0);
  return (
    <button type="button" onClick={() => onRange(range === "all" ? "month" : "all")} className="block w-full text-left" aria-label="Switch between all time and this month">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Charges", String(charges)],
          ["kWh", kwhText(kwh).replace(" kWh", "")],
          ["Spent", rupeeText(spent)],
        ].map(([label, value]) => (
          <span key={label} className="rounded-3xl bg-white p-3.5 dark:bg-zinc-900">
            <span className="block truncate text-lg font-semibold tabular-nums">{value}</span>
            <span className="block text-[11px] text-zinc-500">{label}</span>
          </span>
        ))}
      </div>
      <span className="mt-1.5 flex gap-1 px-1 text-[11px]">
        <span className={cn(range === "all" ? "font-medium text-zinc-900 dark:text-zinc-100" : "text-zinc-400")}>All time</span>
        <span className="text-zinc-300">·</span>
        <span className={cn(range === "month" ? "font-medium text-zinc-900 dark:text-zinc-100" : "text-zinc-400")}>This month</span>
        <span className="ml-auto text-zinc-400">Tap to switch</span>
      </span>
    </button>
  );
}

function ChargeRow({ c, payments }: { c: HistCharge; payments: HistPayment[] }) {
  const bill = chargeBill(c, payments);
  return (
    <Link href={`/history/${c.id}`} className="flex items-center gap-3 rounded-3xl bg-white p-3 pr-3.5 active:scale-[0.99] dark:bg-zinc-900">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
        <Zap className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{c.charger ?? "Charger"}</span>
        <span className="block truncate text-xs text-zinc-500">
          {timeText(c.started_at)}
          {c.ended_at ? ` · ${durationText(Date.parse(c.ended_at) - Date.parse(c.started_at))}` : " · charging now"} · {SOURCE_TEXT[c.source] ?? c.source}
        </span>
      </span>
      <span className="text-right">
        <span className="block text-sm font-semibold tabular-nums">{kwhText(c.kwh)}</span>
        <span className="block text-xs text-zinc-500">
          {billText(bill, c, rupeeText)}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-zinc-300 dark:text-zinc-600" />
    </Link>
  );
}

export function paymentRows(p: HistPayment): [string, string | null][] {
  return [
    ["Order", p.order_id],
    ["For", p.kind === "topup" ? (p.for_phone ? `Wallet of ${p.for_phone}` : "Your wallet") : null],
    ["Paid", p.paid_at ? `${rupeeText(p.amount)} on ${dateTimeText(p.paid_at)}` : null],
    ["Method", methodText(p)],
    ["Payment ref.", p.cf_payment_id],
    ["Bank ref.", p.bank_reference],
    ["Bought", `${kwhText(p.kwh_bought)} at ${rupeeText(p.price_per_kwh)}/kWh`],
    [p.kind === "topup" ? "Used" : "Charged", p.kwh_delivered !== null && p.amount_used !== null ? `${kwhText(p.kwh_delivered)} = ${rupeeText(p.amount_used)}` : null],
    ["Refund", p.refund_amount !== null && p.refund_amount > 0 ? `${rupeeText(p.refund_amount)}${p.refund_at ? ` on ${dateTimeText(p.refund_at)}` : ""}` : null],
    ["Cashback in it", p.cashback_amount ? rupeeText(p.cashback_amount) : null],
    ["Refund state", p.refund_amount !== null && p.refund_amount > 0 ? paymentState(p) : null],
    ["Refund ref.", p.refund_arn ?? p.refund_id],
    ["Reached your bank", p.refund_done_at ? dateTimeText(p.refund_done_at) : null],
  ];
}

export function Rows({ rows }: { rows: [string, string | null][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="text-zinc-500">{k}</dt>
            <dd className="break-all text-right">{v}</dd>
          </React.Fragment>
        ))}
    </dl>
  );
}

function PaymentCard({ p }: { p: HistPayment }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Card className="p-0">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 p-3 pr-3.5 text-left" aria-expanded={open}>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300">
          <Receipt className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">
            {rupeeText(p.amount)} · {p.kind === "topup" ? (p.site ? `Balance · ${p.site}` : "Wallet top-up") : (p.charger ?? p.site ?? "Payment")}
          </span>
          <span className="block truncate text-xs text-zinc-500">
            {dateTimeText(p.created_at)} · {paymentState(p)}
          </span>
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-zinc-400 transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div className="border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">
          <Rows rows={paymentRows(p)} />
        </div>
      ) : null}
    </Card>
  );
}
