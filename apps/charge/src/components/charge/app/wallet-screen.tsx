"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Banknote, CalendarClock, ChevronRight, Plus, RefreshCw, Zap } from "lucide-react";
import { kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import type { Profile, WalletEntry, WalletHistory } from "@/lib/charge/driver";
import { phoneText } from "@/lib/charge/phone";
import { cn } from "@/lib/utils";
import { call } from "./api";
import { Keypad, type Amount } from "./amount-entry";
import { AppLinksSheet } from "./app-links-sheet";
import { Banner, Card, Pill, Screen, TopBar } from "./kit";
import { UpiSheet, type UpiApps } from "./upi-sheet";

// The wallet (docs/CHARGE_APP_V5.md phase 5): one rupee wallet for every charger. The balance and what it charges, Add money (keypad and
// chips, then the UPI apps), pay as you go through a UPI AutoPay mandate (with its limit), taking money back to the bank, and every
// transaction. Until wallets are switched on (the legal check) it holds test money: added at once, nothing collected.

const CHIPS = [100, 200, 500, 1000];
const POSTPAID_CHIPS = [200, 500, 1000, 2000];

/** A price to say what the wallet charges: the one of the driver's last charge from it. */
export function refPrice(entries: WalletEntry[]): number | null {
  return entries.find((e) => e.kind === "charge" && e.price_per_kwh !== null)?.price_per_kwh ?? null;
}

export function WalletScreen({ w, p, order, mandate }: { w: WalletHistory; p: Profile; order: string | null; mandate: string | null }) {
  const router = useRouter();
  const [panel, setPanel] = React.useState<null | "add" | "out">(null);
  const [amount, setAmount] = React.useState<Amount>({ by: "amount", value: "" });
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [upi, setUpi] = React.useState<{ session: string; mode: "sandbox" | "production"; amount: number; order: string } | null>(null);
  const [waiting, setWaiting] = React.useState<string | null>(order);
  const [sheet, setSheet] = React.useState<{ apps: UpiApps | null; url: string | null } | null>(null);
  const [email, setEmail] = React.useState(p.driver.email ?? "");
  const [limit, setLimit] = React.useState<number>(p.mandate?.max_amount ?? p.driver.postpaid_limit ?? 500);

  const wallet = w.wallet;
  const price = refPrice(w.entries);
  const n = Number(amount.value) || 0;

  // after a payment (?order= or a UPI app): wait for it to come in
  React.useEffect(() => {
    if (!waiting) return;
    let stop = false;
    let tries = 0;
    async function check() {
      const r = await call<{ status: string }>(`/api/c/pay/status?order=${encodeURIComponent(waiting!)}`);
      if (stop) return;
      tries++;
      if (r.ok && r.data.status === "paid") {
        setWaiting(null);
        setUpi(null);
        setNotice("Money added to your wallet.");
        window.history.replaceState(null, "", "/wallet");
        router.refresh();
      } else if ((r.ok && (r.data.status === "failed" || r.data.status === "expired")) || tries > 40) {
        setWaiting(null);
        setUpi(null);
        setError(tries > 40 ? "The payment has not come in yet. It shows up here once it does." : "The payment did not go through. Nothing was taken.");
        window.history.replaceState(null, "", "/wallet");
      } else setTimeout(check, 3_000);
    }
    void check();
    return () => {
      stop = true;
    };
  }, [waiting, router]);

  // back from approving AutoPay: ask Cashfree how it went
  React.useEffect(() => {
    if (!mandate) return;
    void call<{ status: string }>(`/api/c/mandate?id=${encodeURIComponent(mandate)}`).then((r) => {
      if (r.ok && r.data.status === "active") setNotice("Pay as you go is on.");
      else if (r.ok && r.data.status === "pending") setNotice("Your bank is approving the mandate. This page updates once it is done.");
      else if (r.ok) setError("The mandate was not approved. Try again.");
      window.history.replaceState(null, "", "/wallet");
      router.refresh();
    });
  }, [mandate, router]);

  async function add() {
    setBusy("add");
    setError(null);
    const r = await call<{ test?: boolean; payment_session_id: string; mode: "sandbox" | "production"; amount: number; order_id: string }>("/api/c/topup", { amount: n, back: "/wallet" });
    if (!r.ok) {
      setBusy(null);
      return setError(r.data.error ?? "Could not add money.");
    }
    if (r.data.test) {
      setBusy(null);
      setPanel(null);
      setAmount({ by: "amount", value: "" });
      setNotice(`${rupeeText(r.data.amount)} test money added.`);
      return router.refresh();
    }
    setUpi({ session: r.data.payment_session_id, mode: r.data.mode, amount: Number(r.data.amount), order: r.data.order_id });
  }

  async function takeOut() {
    setBusy("out");
    setError(null);
    const r = await call<{ status?: string }>("/api/c/wallet", { withdraw: n });
    setBusy(null);
    if (!r.ok) return setError(r.data.error ?? "Could not take money out.");
    setPanel(null);
    setAmount({ by: "amount", value: "" });
    setNotice(r.data.status === "done" ? `${rupeeText(n)} taken out.` : `${rupeeText(n)} is on its way back to your bank (a few working days).`);
    router.refresh();
  }

  async function save(patch: Record<string, unknown>, ok: string) {
    setBusy("save");
    setError(null);
    const r = await call("/api/c/profile", patch);
    setBusy(null);
    if (!r.ok) return setError(r.data.error ?? "Could not save.");
    setNotice(ok);
    router.refresh();
  }

  async function setupAutoPay() {
    setError(null);
    if (!p.driver.email) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Enter your e-mail: the bank sends the mandate details there.");
      const s = await call("/api/c/profile", { email: email.trim() });
      if (!s.ok) return setError(s.data.error ?? "Could not save your e-mail.");
    }
    setBusy("mandate");
    const r = await call<{ apps: UpiApps; url: string | null; subscription_id: string }>("/api/c/mandate", { max_amount: limit });
    setBusy(null);
    if (!r.ok) return setError(r.data.error ?? "Could not set up pay as you go.");
    setSheet({ apps: r.data.apps, url: r.data.url });
  }

  async function stopAutoPay() {
    setBusy("mandate");
    setError(null);
    const r = await call("/api/c/mandate", undefined, "DELETE");
    setBusy(null);
    if (!r.ok) return setError(r.data.error ?? "Could not switch pay as you go off.");
    setNotice("Pay as you go is off. The mandate is cancelled.");
    router.refresh();
  }

  const upiOrder = upi?.order ?? null;
  const upiOpened = React.useCallback(() => {
    if (upiOrder) setWaiting(upiOrder);
  }, [upiOrder]);
  const upiClosed = React.useCallback(() => {
    setUpi(null);
    setBusy(null);
  }, []);

  const m = p.mandate;
  const owed = wallet.balance < 0 ? -wallet.balance : 0;

  return (
    <Screen>
      <TopBar back="/" />

      {/* the balance */}
      <section className="mt-4 overflow-hidden rounded-[28px] bg-gradient-to-br from-emerald-500 to-emerald-700 p-5 text-white">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium opacity-90">WayTara wallet</p>
          {!wallet.live ? <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">Test money</span> : null}
        </div>
        <p className="mt-2 text-[44px] font-semibold leading-none tracking-tight tabular-nums">{rupeeText(wallet.balance)}</p>
        <p className="mt-2 text-sm opacity-90">
          {price ? `≈ ${kwhText(Math.max(0, wallet.balance) / price)} at ${rupeeText(price)}/kWh` : "Use it at any WayTara charger"}
          {wallet.held > 0 ? ` · ${rupeeText(wallet.held)} held for a charge` : ""}
        </p>
        {wallet.postpaid_room > 0 ? <p className="mt-1 text-xs opacity-80">You can charge for {rupeeText(wallet.available)} now, with pay as you go.</p> : null}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setPanel(panel === "add" ? null : "add")} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-white text-sm font-semibold text-emerald-700">
            <Plus className="size-4" /> Add money
          </button>
          <button type="button" onClick={() => setPanel(panel === "out" ? null : "out")} disabled={wallet.balance <= 0} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-white/15 text-sm font-semibold disabled:opacity-50">
            <Banknote className="size-4" /> Take out
          </button>
        </div>
      </section>

      <div className="mt-3 space-y-2">
        {error ? <Banner tone="error">{error}</Banner> : null}
        {notice ? <Banner tone="good">{notice}</Banner> : null}
        {waiting ? <Banner tone="plain">Waiting for your payment… this takes a few seconds after you pay.</Banner> : null}
        {owed > 0 ? <Banner tone="warn">Your wallet is {rupeeText(owed)} below zero. It is collected through UPI AutoPay, or add money now.</Banner> : null}
      </div>

      {panel ? (
        <Card className="mt-3">
          <p className="text-sm font-medium">{panel === "add" ? "Add money" : `Take out (up to ${rupeeText(Math.max(0, wallet.balance - wallet.held))})`}</p>
          <p className={cn("mt-2 text-center text-5xl font-semibold tabular-nums", !amount.value && "text-zinc-300 dark:text-zinc-700")}>₹{amount.value || "0"}</p>
          {panel === "add" && price && n > 0 ? <p className="mt-1 text-center text-xs text-zinc-500">≈ {kwhText(n / price)} at {rupeeText(price)}/kWh</p> : null}
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {CHIPS.map((c) => (
              <button key={c} type="button" onClick={() => setAmount({ by: "amount", value: String(c) })} className={cn("rounded-full px-4 py-2 text-sm font-medium ring-1", amount.value === String(c) ? "bg-zinc-900 text-white ring-zinc-900 dark:bg-white dark:text-zinc-900" : "ring-zinc-200 dark:ring-zinc-800")}>
                {rupeeText(c)}
              </button>
            ))}
          </div>
          <div className="mt-3">
            <Keypad value={amount} onChange={setAmount} />
          </div>
          <Pill className="mt-3" busy={busy === "add" || busy === "out"} disabled={panel === "add" ? n < 10 : n < 1} onClick={() => void (panel === "add" ? add() : takeOut())}>
            {panel === "add" ? (n >= 10 ? `Add ${rupeeText(n)}` : "Add at least ₹10") : n >= 1 ? `Take out ${rupeeText(n)}` : "Enter an amount"}
          </Pill>
        </Card>
      ) : null}

      {/* pay as you go */}
      <Card className="mt-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-[15px] font-semibold">
              <CalendarClock className="size-4 text-emerald-500" /> Pay as you go
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {m?.status === "active"
                ? `UPI AutoPay is set up, up to ${rupeeText(m.max_amount)}. When the wallet runs out, charging carries on and the amount is collected the next day.`
                : m?.status === "pending"
                  ? "Waiting for your bank to approve the mandate."
                  : "Keep charging when the wallet runs out; your bank collects it the next day by UPI AutoPay."}
            </p>
          </div>
          {m?.status === "active" ? (
            <button
              type="button"
              role="switch"
              aria-checked={p.driver.postpaid_on}
              aria-label="Pay as you go"
              onClick={() => void save({ postpaid_on: !p.driver.postpaid_on }, p.driver.postpaid_on ? "Pay as you go is paused." : "Pay as you go is on.")}
              className={cn("relative h-7 w-12 shrink-0 rounded-full transition", p.driver.postpaid_on ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700")}
            >
              <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition", p.driver.postpaid_on ? "left-[22px]" : "left-0.5")} />
            </button>
          ) : null}
        </div>
        {m?.status !== "active" ? (
          <div className="mt-3 space-y-3">
            <div>
              <p className="text-xs text-zinc-500">Limit</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {POSTPAID_CHIPS.map((c) => (
                  <button key={c} type="button" onClick={() => setLimit(c)} className={cn("rounded-full px-3.5 py-1.5 text-sm font-medium ring-1", limit === c ? "bg-zinc-900 text-white ring-zinc-900 dark:bg-white dark:text-zinc-900" : "ring-zinc-200 dark:ring-zinc-800")}>
                    {rupeeText(c)}
                  </button>
                ))}
              </div>
            </div>
            {!p.driver.email ? (
              <label className="block">
                <span className="text-xs text-zinc-500">E-mail (your bank sends the mandate details here)</span>
                <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" className="mt-1.5 h-11 w-full rounded-2xl bg-zinc-100 px-4 text-[15px] outline-none focus:ring-2 focus:ring-emerald-500 dark:bg-zinc-800" />
              </label>
            ) : null}
            <Pill busy={busy === "mandate"} onClick={() => void setupAutoPay()}>
              Set up UPI AutoPay
            </Pill>
            <p className="text-[11px] text-zinc-500">₹1 is taken to approve the mandate and given back. Nothing else is taken unless your wallet goes below zero.</p>
          </div>
        ) : (
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs text-zinc-500">Limit {rupeeText(Math.min(p.driver.postpaid_limit, m.max_amount))}</span>
            <button type="button" onClick={() => void stopAutoPay()} disabled={busy === "mandate"} className="text-xs font-medium text-red-600">
              Cancel the mandate
            </button>
          </div>
        )}
        {p.collections.length > 0 ? (
          <ul className="mt-3 space-y-1 border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800">
            {p.collections.slice(0, 3).map((c) => (
              <li key={c.payment_id} className="flex justify-between">
                <span>Collected by AutoPay · {new Date(c.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                <span>
                  {rupeeText(c.amount)} · {c.status === "SUCCESS" ? "done" : c.status === "FAILED" ? "failed" : "on its way"}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      {/* transactions */}
      <section className="mt-5">
        <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-zinc-500">Transactions</h2>
        {w.holds.length > 0 ? (
          <Card className="mt-2 flex items-center gap-3 p-3.5">
            <RefreshCw className="size-4 text-amber-500" />
            <span className="flex-1 text-sm">Held for {w.holds.map((h) => h.charger ?? "a charge").join(", ")}</span>
            <span className="text-sm tabular-nums">{rupeeText(w.holds.reduce((s, h) => s + Number(h.amount_held), 0))}</span>
          </Card>
        ) : null}
        <div className="mt-2 space-y-1.5">
          {w.entries.length === 0 ? <Card className="py-6 text-center text-sm text-zinc-500">No transactions yet.</Card> : null}
          {w.entries.map((e) => (
            <EntryRow key={e.id} e={e} />
          ))}
        </div>
      </section>

      {upi ? <UpiSheet session={upi.session} mode={upi.mode} amount={upi.amount} onOpened={upiOpened} onClose={upiClosed} /> : null}
      {sheet ? (
        <AppLinksSheet
          title="Approve UPI AutoPay"
          text={`Approve a mandate of up to ${rupeeText(limit)} in your UPI app. Come back here afterwards.`}
          apps={sheet.apps}
          url={sheet.url}
          onClose={() => {
            setSheet(null);
            router.refresh();
          }}
        />
      ) : null}
    </Screen>
  );
}

function EntryRow({ e }: { e: WalletEntry }) {
  const date = new Date(e.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const title =
    e.kind === "topup"
      ? e.by_phone
        ? `Added by ${phoneText(e.by_phone)}`
        : "Money added"
      : e.kind === "charge"
        ? `${e.charger ?? "Charge"}${e.by_phone ? ` · ${phoneText(e.by_phone)}` : ""}`
        : e.kind === "withdraw"
          ? `Taken out${e.withdraw_status === "pending" ? " · on its way" : e.withdraw_status === "failed" ? " · failed" : ""}`
          : e.kind === "cashback"
            ? `Cashback${e.site ? ` from ${e.site}` : ""}`
            : (e.note ?? "Adjustment");
  const sub = e.kind === "charge" && e.kwh_charged !== null ? `${kwhText(e.kwh_charged)}${e.price_per_kwh ? ` at ${rupeeText(e.price_per_kwh)}/kWh` : ""} · ${date}` : `${e.payment_method ? `${e.payment_method.toUpperCase()} · ` : ""}${date}`;
  const icon = e.kind === "charge" ? <Zap className="size-4" /> : e.amount >= 0 ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />;
  const body = (
    <>
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", e.amount >= 0 ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60" : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300")}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {title}
          {e.is_test ? <span className="ml-1.5 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800">TEST</span> : null}
        </span>
        <span className="block truncate text-xs text-zinc-500">{sub}</span>
      </span>
      <span className={cn("text-sm font-semibold tabular-nums", e.amount >= 0 ? "text-emerald-600" : "")}>
        {e.amount >= 0 ? "+" : "−"}
        {rupeeText(Math.abs(e.amount))}
      </span>
      {e.session_id ? <ChevronRight className="size-4 text-zinc-300" /> : null}
    </>
  );
  return e.session_id ? (
    <Link href={`/history/${e.session_id}`} className="flex items-center gap-3 rounded-2xl bg-white p-3 dark:bg-zinc-900">
      {body}
    </Link>
  ) : (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-3 dark:bg-zinc-900">{body}</div>
  );
}
