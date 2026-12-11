"use client";

import * as React from "react";
import { BatteryCharging, CreditCard, Gift, Loader2, PlugZap, Square, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { AVAILABILITY_TEXT, durationText, kwhText, type ChargerAvailability } from "@/lib/ev";
import { amountFor, kwhFor, rupeeText } from "@waytara/charge/money";
import type { ChargeView } from "@/lib/charge/driver";
import { PhoneSignIn } from "./phone-sign-in";
import { AddToHome } from "./add-to-home";
import { Frame, Note, call, useSignOut } from "./shared";

// One charger, for the signed-in driver: what they may use here (their registered allowance, the charger's free allowance, a payment) and
// Start / Stop. The car must be plugged in to start. Paying opens Cashfree's page and comes back here (?order=...), which waits for the payment.

type Loaded = { state: "loading" } | { state: "signed_out" } | { state: "error"; message: string } | { state: "ok"; view: ChargeView };

declare global {
  interface Window {
    Cashfree?: (o: { mode: "sandbox" | "production" }) => { checkout: (o: { paymentSessionId: string; redirectTarget?: string }) => Promise<unknown> };
  }
}

function loadCashfree(): Promise<NonNullable<Window["Cashfree"]>> {
  if (window.Cashfree) return Promise.resolve(window.Cashfree);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    s.async = true;
    s.onload = () => (window.Cashfree ? resolve(window.Cashfree) : reject(new Error("no Cashfree")));
    s.onerror = () => reject(new Error("Cashfree did not load"));
    document.head.appendChild(s);
  });
}

export function ChargerApp({ equipment, label, siteName, order }: { equipment: string; label: string; siteName: string; order: string | null }) {
  const [loaded, setLoaded] = React.useState<Loaded>({ state: "loading" });
  const [busy, setBusy] = React.useState<null | "start" | "stop" | "pay">(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [paying, setPaying] = React.useState<string | null>(order);
  const [now, setNow] = React.useState(() => Date.now());

  const load = React.useCallback(async () => {
    const r = await call<ChargeView>(`/api/c/view?equipment=${equipment}`);
    setNow(Date.now());
    if (r.status === 401) return setLoaded({ state: "signed_out" });
    if (!r.ok) return setLoaded((l) => (l.state === "ok" ? l : { state: "error", message: r.data.error ?? "Could not load this charger." }));
    setLoaded({ state: "ok", view: r.data });
  }, [equipment]);

  React.useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const view = loaded.state === "ok" ? loaded.view : null;
  const fast = Boolean(view?.open) || view?.availability === "free" || view?.availability === "plugged" || paying !== null;
  React.useEffect(() => {
    if (loaded.state !== "ok") return;
    const t = setInterval(() => void load(), fast ? 4_000 : 15_000);
    return () => clearInterval(t);
  }, [load, fast, loaded.state]);

  // back from the payment page: wait for the payment to come in
  React.useEffect(() => {
    if (!paying || loaded.state !== "ok") return;
    let stop = false;
    let tries = 0;
    async function check() {
      const r = await call<{ status: string }>(`/api/c/pay/status?order=${encodeURIComponent(paying!)}`);
      if (stop) return;
      tries++;
      if (r.ok && r.data.status === "paid") {
        setPaying(null);
        setNotice("Payment received. Plug in and press Start.");
        window.history.replaceState(null, "", window.location.pathname);
        void load();
      } else if ((r.ok && (r.data.status === "failed" || r.data.status === "expired")) || tries > 40) {
        setPaying(null);
        setError(tries > 40 ? "The payment has not come in yet. If money was taken, it is refunded automatically." : "The payment did not go through. Nothing was charged.");
        window.history.replaceState(null, "", window.location.pathname);
      } else setTimeout(check, 3_000);
    }
    void check();
    return () => {
      stop = true;
    };
  }, [paying, loaded.state, load]);

  const signOut = useSignOut(React.useCallback(() => setLoaded({ state: "signed_out" }), []));

  async function start(source: "access" | "free" | "paid", payment?: string) {
    setBusy("start");
    setError(null);
    setNotice(null);
    const r = await call<{ queued?: boolean }>("/api/c/start", { equipment, source, payment });
    setBusy(null);
    if (!r.ok) return setError(r.data.error ?? "Could not start.");
    setNotice(r.data.queued ? "The charger is out of contact; it starts as soon as it is back." : "Starting… the charger begins in a few seconds.");
    void load();
  }

  async function stop() {
    setBusy("stop");
    setError(null);
    const r = await call("/api/c/stop", { equipment });
    setBusy(null);
    if (!r.ok) return setError(r.data.error ?? "Could not stop.");
    setNotice("Stopping…");
    void load();
  }

  async function pay(q: { kwh?: number; amount?: number }) {
    setBusy("pay");
    setError(null);
    const r = await call<{ payment_session_id: string; mode: "sandbox" | "production"; order_id: string; test?: boolean }>("/api/c/pay", { equipment, ...q });
    if (!r.ok) {
      setBusy(null);
      return setError(r.data.error ?? "Could not start the payment.");
    }
    if (r.data.test) {
      setBusy(null);
      setNotice("Test mode: nothing to pay. Plug in and press Start.");
      return void load();
    }
    try {
      const Cashfree = await loadCashfree();
      await Cashfree({ mode: r.data.mode }).checkout({ paymentSessionId: r.data.payment_session_id, redirectTarget: "_self" });
    } catch {
      setBusy(null);
      setError("The payment page could not be opened. Try again.");
    }
  }

  const title = label;
  if (loaded.state === "signed_out")
    return (
      <Frame title={title} eyebrow={siteName}>
        <PhoneSignIn onDone={load} />
      </Frame>
    );
  if (loaded.state !== "ok")
    return (
      <Frame title={title} eyebrow={siteName}>
        {loaded.state === "loading" ? (
          <div className="flex justify-center py-20 text-theme-muted">
            <Loader2 className="size-6 animate-spin" aria-label="Loading" />
          </div>
        ) : (
          <Note title="Could not load this charger" body={loaded.message} tone="warn" />
        )}
      </Frame>
    );

  const v = loaded.view;
  const plugged = v.availability === "plugged";
  const a = v.access;
  const accessLeft = a?.use ? minLeft(a.use.left_today, a.use.left_month) : null;
  const accessEnded = a?.ends_at ? Date.parse(a.ends_at) <= now : false;
  const accessUsable = a !== null && a.status === "active" && !accessEnded && (accessLeft === null || accessLeft > 0.05);
  const freeUsable = v.free !== null && v.free.left_today > 0.05;
  const canPay = v.payments_on && v.price_per_kwh !== null && (v.charger.public ? !(a && a.status !== "active") : a !== null && a.status === "active" && a.after_limit === "pay");
  const startDisabled = !plugged || busy !== null || paying !== null;

  return (
    <Frame title={title} eyebrow={v.charger.site_name} signedIn onSignOut={signOut}>
      <StatusChip availability={v.availability} kw={v.kw} />
      {error ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">{error}</p> : null}
      {notice ? <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">{notice}</p> : null}
      {paying ? (
        <Note title="Waiting for your payment…" body="This takes a few seconds after you pay.">
          <Loader2 className="mt-3 size-5 animate-spin text-theme-muted" />
        </Note>
      ) : null}

      {v.open ? (
        <section className="mt-5 rounded-2xl border border-emerald-300/60 bg-emerald-50 p-5 dark:bg-emerald-950/30">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <BatteryCharging className="size-5 animate-pulse" />
            <span className="font-medium">Charging your car</span>
          </div>
          <p className="mt-3 text-4xl font-semibold tabular-nums text-theme-primary">{kwhText(v.kwh_now ?? 0)}</p>
          <p className="mt-1 text-sm text-theme-secondary">
            {v.kw !== null ? `${v.kw.toFixed(1)} kW · ` : ""}
            for {durationText(now - Date.parse(v.open.started_at))}
            {v.open.target_kwh !== null ? ` · stops at ${kwhText(v.open.target_kwh)}` : ""}
          </p>
          {v.open.target_kwh ? <Meter value={(v.kwh_now ?? 0) / v.open.target_kwh} /> : null}
          <Button className="mt-5 h-12 w-full bg-red-600 text-base text-white hover:bg-red-700" onClick={stop} disabled={busy !== null}>
            {busy === "stop" ? <Loader2 className="size-4 animate-spin" /> : <Square className="size-4" />}
            Stop charging
          </Button>
        </section>
      ) : (
        <>
          {!plugged && v.availability === "free" ? <Note title="Plug in your car" body="Start comes on once the charger sees the car." /> : null}
          {v.unused_payment ? (
            <Option
              icon={<CreditCard className="size-5" />}
              title={`${v.test_mode ? "Ready" : "Paid"}: ${kwhText(v.unused_payment.kwh_bought)}`}
              body={
                v.test_mode
                  ? `Test charge (${rupeeText(v.unused_payment.amount)}, nothing collected). It stops at ${kwhText(v.unused_payment.kwh_bought)}.`
                  : `${rupeeText(v.unused_payment.amount)} paid. What you do not use is refunded right after the charge.`
              }
              action={<StartButton busy={busy === "start"} disabled={startDisabled} onClick={() => start("paid", v.unused_payment!.id)} />}
              highlight
            />
          ) : null}
          {a ? (
            <Option
              icon={<Zap className="size-5" />}
              title={a.name ? `Registered: ${a.name}` : "Your number is registered here"}
              body={
                a.status !== "active"
                  ? "Charging for your number is paused by the site."
                  : accessEnded
                    ? `Your access ended on ${new Date(a.ends_at!).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}. Ask the site to renew it.`
                  : [
                      a.daily_kwh !== null ? `${kwhText(a.use?.left_today ?? a.daily_kwh)} left today` : null,
                      a.monthly_kwh !== null ? `${kwhText(a.use?.left_month ?? a.monthly_kwh)} left this month` : null,
                      a.daily_kwh === null && a.monthly_kwh === null ? "No limit" : null,
                      a.billing === "statement" && a.price_per_kwh !== null ? `billed by the site at ${rupeeText(a.price_per_kwh)}/kWh` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
              }
              action={accessUsable ? <StartButton busy={busy === "start"} disabled={startDisabled} onClick={() => start("access")} /> : null}
              footer={a.status === "active" && !accessEnded && !accessUsable ? (a.after_limit === "pay" ? "Your allowance is used up. You can pay below to charge more." : "Your allowance is used up for now.") : null}
            />
          ) : null}
          {v.free ? (
            <Option
              icon={<Gift className="size-5" />}
              title={`Free: ${kwhText(v.free.kwh_day)} a day`}
              body={freeUsable ? `${kwhText(v.free.left_today)} left today` : "Today's free charging is used up."}
              action={freeUsable ? <StartButton busy={busy === "start"} disabled={startDisabled} onClick={() => start("free")} /> : null}
            />
          ) : null}
          {canPay && !v.unused_payment ? <PayBox price={v.price_per_kwh!} busy={busy === "pay"} onPay={pay} test={v.test_mode} /> : null}
          {!a && !v.free && !canPay && !v.unused_payment ? (
            <Note
              title={v.charger.public && !v.payments_on ? "Paying to charge is not open here yet" : "This charger is for registered numbers"}
              body={`Ask ${v.charger.site_name} to register ${v.driver.phone} for this charger.`}
              tone="warn"
            />
          ) : null}
        </>
      )}
      <p className="mt-6 text-center text-xs text-theme-muted">Signed in as {v.driver.phone}</p>
      <AddToHome />
    </Frame>
  );
}

const minLeft = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));

function StatusChip({ availability, kw }: { availability: ChargerAvailability; kw: number | null }) {
  const tone =
    availability === "plugged" || availability === "yours"
      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      : availability === "free"
        ? "bg-sky-500/10 text-sky-700 dark:text-sky-300"
        : availability === "in_use"
          ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
          : "bg-theme-surface text-theme-muted";
  return (
    <span className={cn("mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium", tone)}>
      <PlugZap className="size-4" />
      {AVAILABILITY_TEXT[availability]}
      {availability === "yours" && kw !== null ? ` · ${kw.toFixed(1)} kW` : ""}
    </span>
  );
}

function Meter({ value }: { value: number }) {
  return (
    <div className="mt-4 h-2 overflow-hidden rounded-full bg-emerald-500/15">
      <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${Math.max(2, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

function StartButton({ busy, disabled, onClick }: { busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <Button className="h-11 px-5" onClick={onClick} disabled={disabled}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}
      Start
    </Button>
  );
}

function Option({ icon, title, body, action, footer, highlight }: { icon: React.ReactNode; title: string; body: string; action: React.ReactNode; footer?: string | null; highlight?: boolean }) {
  return (
    <section className={cn("mt-4 rounded-2xl border bg-theme-surface p-4", highlight ? "border-emerald-400" : "border-theme-border")}>
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-theme-primary">{title}</p>
          <p className="text-sm text-theme-secondary">{body}</p>
        </div>
        {action}
      </div>
      {footer ? <p className="mt-3 text-sm text-theme-muted">{footer}</p> : null}
    </section>
  );
}

const KWH_CHOICES = [5, 10, 20, 30];

function PayBox({ price, busy, onPay, test }: { price: number; busy: boolean; onPay: (q: { kwh?: number; amount?: number }) => void; test: boolean }) {
  const [by, setBy] = React.useState<"kwh" | "amount">("kwh");
  const [value, setValue] = React.useState("10");
  const n = Number(value);
  const ok = Number.isFinite(n) && n > 0;
  const kwh = ok ? (by === "kwh" ? n : kwhFor(n, price)) : 0;
  const amount = ok ? (by === "kwh" ? amountFor(n, price) : n) : 0;
  const valid = ok && kwh >= 0.5 && kwh <= 200 && amount >= 10;
  return (
    <section className="mt-4 rounded-2xl border border-theme-border bg-theme-surface p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
          <CreditCard className="size-5" />
        </span>
        <div>
          <p className="font-medium text-theme-primary">{test ? "Choose how much to charge" : "Pay and charge"}</p>
          <p className="text-sm text-theme-secondary">{test ? `${rupeeText(price)} per kWh · test mode, no payment` : `${rupeeText(price)} per kWh · unused kWh refunded at once`}</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 rounded-lg bg-theme-bg p-1 text-sm">
        {(["kwh", "amount"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setBy(k);
              setValue(k === "kwh" ? "10" : String(Math.round(amountFor(10, price))));
            }}
            className={cn("rounded-md py-1.5 font-medium", by === k ? "bg-theme-surface text-theme-primary shadow-sm" : "text-theme-muted")}
          >
            {k === "kwh" ? "Units (kWh)" : "Amount (₹)"}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {(by === "kwh" ? KWH_CHOICES : KWH_CHOICES.map((k) => Math.round(amountFor(k, price) / 10) * 10)).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setValue(String(c))}
            className={cn("rounded-full border px-3 py-1 text-sm", String(c) === value ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-theme-border text-theme-secondary")}
          >
            {by === "kwh" ? `${c} kWh` : rupeeText(c)}
          </button>
        ))}
      </div>
      <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ""))} className="mt-3 h-12 text-lg" aria-label={by === "kwh" ? "kWh" : "Amount in rupees"} />
      <p className="mt-2 text-sm text-theme-secondary">{valid ? `${kwhText(kwh)} for ${rupeeText(amount)}` : "Choose between 0.5 and 200 kWh, at least ₹10."}</p>
      <Button className="mt-3 h-12 w-full text-base" disabled={!valid || busy} onClick={() => onPay(by === "kwh" ? { kwh: n } : { amount: n })}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : null}
        {test ? `Continue with ${valid ? kwhText(kwh) : "…"}` : `Pay ${valid ? rupeeText(amount) : ""}`}
      </Button>
      <p className="mt-2 text-xs text-theme-muted">
        {test ? "Test mode: nothing is charged to you. Charging stops at the kWh you chose." : "UPI, card or net banking on Cashfree's secure page. Charging stops at the kWh you paid for."}
      </p>
    </section>
  );
}
