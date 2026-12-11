"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CircleSlash, Gift, PlugZap, Users, Wallet, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import type { ChargeView } from "@/lib/charge/driver";
import { kwText } from "@/lib/charge/board-types";
import { phoneText } from "@/lib/charge/phone";
import { call, rememberSite } from "./api";
import { AmountEntry, amountTotals, type Amount } from "./amount-entry";
import { LiveSession } from "./live-session";
import { Banner, Card, LimitBar, Pill, Screen, Spinner, TopBar } from "./kit";
import { loadCashfree } from "./cashfree-checkout";

// One charger for the signed-in driver (docs/CHARGE_APP_V4.md). Before a charge: how they will charge here (their registered limit, the
// free kWh, or paying — the amount asked like a payment app does) and one button that only wakes up once the car is plugged in. Paying opens
// Cashfree and comes back here (?order=...); once the payment is in, the charge starts by itself. During a charge: the live screen.

type Loaded = { state: "loading" } | { state: "signed_out" } | { state: "error"; message: string } | { state: "ok"; view: ChargeView };
type Mode = "ready" | "access" | "family" | "wallet" | "family_wallet" | "free" | "pay";
type Source = "access" | "free" | "paid" | "wallet" | "family";

const MODE_TEXT: Record<Mode, string> = { ready: "Paid", access: "My limit", family: "Family", wallet: "Wallet", family_wallet: "Family wallet", free: "Free", pay: "Pay" };

/** set just before paying: once that payment is in and the car is plugged in, the charge starts without another tap */
const AUTOSTART = "wt-charge-autostart";
const minLeft = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));

export function ChargeScreen({
  equipment,
  label,
  ratedKw,
  siteId,
  order,
}: {
  equipment: string;
  label: string;
  ratedKw: number | null;
  siteId: string;
  order: string | null;
}) {
  const router = useRouter();
  const [loaded, setLoaded] = React.useState<Loaded>({ state: "loading" });
  const [busy, setBusy] = React.useState<null | "start" | "stop" | "pay">(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [paying, setPaying] = React.useState<string | null>(order);
  const [now, setNow] = React.useState(() => Date.now());
  const [pick, setPick] = React.useState<Mode | null>(null);
  const [amount, setAmount] = React.useState<Amount>({ by: "amount", value: "" });
  const [finished, setFinished] = React.useState<{ kwh: number; cost: number | null } | null>(null);
  const lastOpen = React.useRef<{ kwh: number; price: number | null } | null>(null);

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

  React.useEffect(() => rememberSite(siteId), [siteId]);

  React.useEffect(() => {
    if (loaded.state === "signed_out") router.refresh();
  }, [loaded.state, router]);

  const view = loaded.state === "ok" ? loaded.view : null;
  const fast = Boolean(view?.open) || view?.availability === "free" || view?.availability === "plugged" || paying !== null;
  React.useEffect(() => {
    if (loaded.state !== "ok") return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, fast ? 4_000 : 15_000);
    const tick = setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      clearInterval(t);
      clearInterval(tick);
    };
  }, [load, fast, loaded.state]);

  // the charge ended (Stop, the kWh reached, the car unplugged): say how it went
  React.useEffect(() => {
    if (!view) return;
    if (view.open) {
      const price = view.open.source === "paid" ? view.price_per_kwh : view.open.source === "access" && view.access?.billing === "statement" ? view.access.price_per_kwh : null;
      lastOpen.current = { kwh: view.kwh_now ?? 0, price };
    } else if (lastOpen.current) {
      const l = lastOpen.current;
      lastOpen.current = null;
      setFinished({ kwh: l.kwh, cost: l.price !== null ? l.kwh * l.price : null });
    }
  }, [view]);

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
        window.history.replaceState(null, "", window.location.pathname);
        void load();
      } else if ((r.ok && (r.data.status === "failed" || r.data.status === "expired")) || tries > 40) {
        setPaying(null);
        sessionStorage.removeItem(AUTOSTART);
        setError(tries > 40 ? "The payment has not come in yet. If money was taken, it comes back to you automatically." : "The payment did not go through. Nothing was taken.");
        window.history.replaceState(null, "", window.location.pathname);
      } else setTimeout(check, 3_000);
    }
    void check();
    return () => {
      stop = true;
    };
  }, [paying, loaded.state, load]);

  const start = React.useCallback(
    async (source: Source, payment?: string, fromOwner?: boolean) => {
      setBusy("start");
      setError(null);
      setNotice(null);
      setFinished(null);
      const r = await call<{ queued?: boolean }>("/api/c/start", { equipment, source, payment, from_owner: fromOwner === true });
      setBusy(null);
      if (!r.ok) return setError(r.data.error ?? "Could not start.");
      setNotice(r.data.queued ? "The charger is out of contact; it starts as soon as it is back." : "Starting… the charger begins in a few seconds.");
      void load();
    },
    [equipment, load],
  );

  // paid and plugged in: start by itself (once)
  const unusedId = view?.unused_payment?.id ?? null;
  const pluggedNow = view?.availability === "plugged";
  React.useEffect(() => {
    if (!unusedId || !pluggedNow || busy !== null || paying !== null) return;
    if (sessionStorage.getItem(AUTOSTART) !== equipment) return;
    sessionStorage.removeItem(AUTOSTART);
    const t = setTimeout(() => void start("paid", unusedId), 0);
    return () => clearTimeout(t);
  }, [unusedId, pluggedNow, busy, paying, equipment, start]);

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
    setFinished(null);
    sessionStorage.setItem(AUTOSTART, equipment);
    const r = await call<{ payment_session_id: string; mode: "sandbox" | "production"; order_id: string; test?: boolean }>("/api/c/pay", { equipment, ...q });
    if (!r.ok) {
      setBusy(null);
      sessionStorage.removeItem(AUTOSTART);
      return setError(r.data.error ?? "Could not start the payment.");
    }
    if (r.data.test) {
      setBusy(null);
      return void load();
    }
    try {
      const Cashfree = await loadCashfree();
      await Cashfree({ mode: r.data.mode }).checkout({ paymentSessionId: r.data.payment_session_id, redirectTarget: "_self" });
    } catch {
      setBusy(null);
      sessionStorage.removeItem(AUTOSTART);
      setError("The payment page could not be opened. Try again.");
    }
  }

  const backTo = `/s/${siteId}`;
  if (loaded.state !== "ok")
    return (
      <Screen>
        <TopBar back={backTo} />
        {loaded.state === "error" ? (
          <div className="mt-6">
            <Banner tone="error">{loaded.message}</Banner>
          </div>
        ) : (
          <Spinner />
        )}
      </Screen>
    );

  const v = loaded.view;
  const plugged = v.availability === "plugged";
  const a = v.access;
  const accessLeft = a?.use ? minLeft(a.use.left_today, a.use.left_month) : null;
  const accessEnded = a?.ends_at ? Date.parse(a.ends_at) <= now : false;
  const accessUsable = a !== null && a.status === "active" && !accessEnded && (accessLeft === null || accessLeft > 0.05);
  const freeUsable = v.free !== null && v.free.left_today > 0.05;
  const canPay = v.payments_on && v.price_per_kwh !== null && (v.charger.public ? !(a && a.status !== "active") : a !== null && a.status === "active" && a.after_limit === "pay");

  // in a family: the owner's registered allowance and the owner's wallet, both within the member's own limits (null = no limit), then the
  // extra kWh the owner added; only in the member's hours
  const fam = v.family ?? null;
  const memberLimit = fam ? fam.use.left : null;
  const memberLeft = memberLimit !== null && memberLimit <= 0.05 && fam ? fam.use.extra_left : memberLimit;
  const memberOk = fam !== null && fam.use.in_hours && (memberLeft === null || memberLeft > 0.05);
  const famAccessLeft = fam?.access?.use ? minLeft(fam.access.use.left_today, fam.access.use.left_month) : null;
  const familyUsable = fam !== null && fam.access !== null && fam.access.status === "active" && memberOk && (famAccessLeft === null || famAccessLeft > 0.05);
  // kWh a wallet covers at the price here (a family member pays the owner's price)
  const covers = (w: { available: number } | null, p: number | null) => (w && p ? Math.floor((w.available / p) * 1000) / 1000 : null);
  const walletKwh = covers(v.wallet, v.price_per_kwh);
  const famWalletKwh = fam && memberOk ? minLeft(covers(fam.wallet, fam.price_per_kwh), memberLeft) : null;
  const familyWalletUsable = famWalletKwh !== null && famWalletKwh >= 0.5;
  const walletUsable = walletKwh !== null && walletKwh >= 0.5;

  const modes: Mode[] = v.unused_payment
    ? ["ready"]
    : (
        [
          [accessUsable, "access"],
          [familyUsable, "family"],
          [walletUsable, "wallet"],
          [familyWalletUsable, "family_wallet"],
          [freeUsable, "free"],
          [canPay, "pay"],
        ] as [boolean, Mode][]
      )
        .filter(([ok]) => ok)
        .map(([, m]) => m);
  const mode: Mode | null = pick && modes.includes(pick) ? pick : (modes[0] ?? null);
  const price = v.price_per_kwh;
  const totals = price !== null ? amountTotals(amount, price) : null;

  const header = (
    <Card className="mt-4 flex items-center gap-3">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
        <PlugZap className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px] font-semibold">{label}</p>
        <p className="truncate text-xs text-zinc-500">
          {[v.charger.site_name, ratedKw !== null ? kwText(ratedKw) : null, price !== null && (canPay || v.unused_payment) ? `${rupeeText(price)}/kWh` : null].filter(Boolean).join(" · ")}
        </p>
      </div>
    </Card>
  );

  if (v.open) {
    const source = v.open.source;
    const billPrice = source === "paid" ? price : source === "access" && a?.billing === "statement" ? a.price_per_kwh : null;
    return (
      <Screen>
        <TopBar back={backTo} />
        {header}
        {error ? <div className="mt-3"><Banner tone="error">{error}</Banner></div> : null}
        <LiveSession
          now={now}
          stopping={busy === "stop"}
          onStop={stop}
          f={{
            startedAt: v.open.started_at,
            kwh: v.kwh_now ?? 0,
            targetKwh: v.open.target_kwh,
            kw: v.kw,
            ratedKw,
            source,
            price: billPrice,
            paid: source === "paid" && v.open.target_kwh !== null && price !== null ? Math.round(v.open.target_kwh * price * 100) / 100 : null,
            test: v.test_mode,
          }}
        />
      </Screen>
    );
  }

  const busyOther = v.availability === "in_use";
  let button: { text: string; disabled: boolean; run: () => void } | null = null;
  if (mode === "ready") button = { text: "Start charging", disabled: !plugged, run: () => void start("paid", v.unused_payment!.id) };
  else if (mode === "access") button = { text: "Start charging", disabled: !plugged, run: () => void start("access") };
  else if (mode === "free") button = { text: "Start free charging", disabled: !plugged, run: () => void start("free") };
  else if (mode === "family") button = { text: "Start charging", disabled: !plugged, run: () => void start("family") };
  else if (mode === "wallet") button = { text: "Start from wallet", disabled: !plugged, run: () => void start("wallet") };
  else if (mode === "family_wallet") button = { text: "Start from family wallet", disabled: !plugged, run: () => void start("wallet", undefined, true) };
  else if (mode === "pay" && totals)
    button = {
      text: !totals.valid ? "Enter how much to charge" : v.test_mode ? `Continue with ${kwhText(totals.kwh)}` : `Pay ${rupeeText(totals.amount)} & start charging`,
      disabled: !plugged || !totals.valid,
      run: () => void pay(amount.by === "kwh" ? { kwh: Number(amount.value) } : { amount: Number(amount.value) }),
    };

  return (
    <Screen>
      <TopBar back={backTo} />
      {header}
      <PlugLine availability={v.availability} />

      {modes.length > 1 ? (
        <div className="mt-4 flex gap-1 overflow-x-auto rounded-full bg-white p-1 [scrollbar-width:none] dark:bg-zinc-900" role="tablist">
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setPick(m)}
              className={cn(
                "h-10 flex-1 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-medium transition",
                mode === m ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : "text-zinc-500",
              )}
            >
              {MODE_TEXT[m]}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-3 space-y-2">
        {finished ? (
          <Banner tone="good">
            Charge finished: {kwhText(finished.kwh)}
            {finished.cost !== null ? ` · ${rupeeText(finished.cost)}` : ""}.{" "}
            <Link href="/history" className="font-medium underline underline-offset-2">
              See details
            </Link>
          </Banner>
        ) : null}
        {error ? <Banner tone="error">{error}</Banner> : null}
        {notice ? <Banner tone="good">{notice}</Banner> : null}
        {paying ? <Banner tone="plain">Waiting for your payment… this takes a few seconds after you pay.</Banner> : null}
      </div>

      <div className="flex flex-1 flex-col justify-center py-4">
        {mode === "ready" ? (
          <Card className="text-center">
            <Check className="mx-auto size-7 text-emerald-500" />
            <p className="mt-2 text-lg font-semibold">{v.test_mode ? "Ready" : "Paid"}: {kwhText(v.unused_payment!.kwh_bought)}</p>
            <p className="mt-1 text-sm text-zinc-500">
              {v.test_mode ? "Test charge, nothing collected." : `${rupeeText(v.unused_payment!.amount)} paid. What you do not use comes back to you right after.`}
            </p>
          </Card>
        ) : mode === "access" && a ? (
          <Card>
            <div className="flex items-center gap-2 text-sm font-medium">
              <Zap className="size-4 text-emerald-500" /> {a.name ? `Registered: ${a.name}` : "Your number is registered here"}
            </div>
            <div className="mt-3 space-y-3">
              {a.daily_kwh !== null ? <LimitBar label="Today" used={a.use?.used_today ?? 0} total={a.daily_kwh} /> : null}
              {a.monthly_kwh !== null ? <LimitBar label="This month" used={a.use?.used_month ?? 0} total={a.monthly_kwh} /> : null}
              {a.daily_kwh === null && a.monthly_kwh === null ? <p className="text-sm text-zinc-500">No limit. It charges until the car is full.</p> : null}
            </div>
            {a.billing === "statement" && a.price_per_kwh !== null ? <p className="mt-3 text-xs text-zinc-500">Billed by the site at {rupeeText(a.price_per_kwh)}/kWh.</p> : null}
          </Card>
        ) : mode === "family" && fam?.access ? (
          <Card>
            <div className="flex items-center gap-2 text-sm font-medium">
              <Users className="size-4 text-emerald-500" /> On {phoneText(fam.owner_phone)}&apos;s account
            </div>
            <div className="mt-3 space-y-3">
              {fam.limits.daily_kwh !== null ? <LimitBar label="Your limit today" used={fam.use.used_today} total={fam.use.today_allowance ?? fam.limits.daily_kwh} /> : null}
              {fam.access.daily_kwh !== null ? <LimitBar label="Shared today" used={fam.access.use?.used_today ?? 0} total={fam.access.daily_kwh} /> : null}
              {fam.access.monthly_kwh !== null ? <LimitBar label="Shared this month" used={fam.access.use?.used_month ?? 0} total={fam.access.monthly_kwh} /> : null}
              {fam.limits.daily_kwh === null && fam.access.daily_kwh === null && fam.access.monthly_kwh === null ? (
                <p className="text-sm text-zinc-500">No limit. It charges until the car is full.</p>
              ) : null}
            </div>
          </Card>
        ) : mode === "wallet" && v.wallet && walletKwh !== null ? (
          <Card className="text-center">
            <Wallet className="mx-auto size-7 text-emerald-500" />
            <p className="mt-2 text-lg font-semibold">{rupeeText(v.wallet.available)} in your wallet</p>
            <p className="mt-1 text-sm text-zinc-500">
              Up to {kwhText(walletKwh)} at {rupeeText(v.price_per_kwh ?? 0)}/kWh. It stops by itself when the wallet runs out; only the kWh you charge are taken.
            </p>
            <Link href="/limits" className="mt-3 inline-block text-sm font-medium underline underline-offset-2">
              Add money
            </Link>
          </Card>
        ) : mode === "family_wallet" && fam?.wallet && famWalletKwh !== null ? (
          <Card className="text-center">
            <Users className="mx-auto size-7 text-emerald-500" />
            <p className="mt-2 text-lg font-semibold">{kwhText(famWalletKwh)} you can use</p>
            <p className="mt-1 text-sm text-zinc-500">
              From {phoneText(fam.owner_phone)}&apos;s wallet at {rupeeText(fam.price_per_kwh ?? 0)}/kWh{memberLeft !== null ? ", within your limit" : ""}. Only the kWh you charge are taken.
            </p>
          </Card>
        ) : mode === "free" && v.free ? (
          <Card className="text-center">
            <Gift className="mx-auto size-7 text-emerald-500" />
            <p className="mt-2 text-lg font-semibold">{kwhText(v.free.left_today)} free today</p>
            <p className="mt-1 text-sm text-zinc-500">{kwhText(v.free.kwh_day)} free a day at this charger.</p>
          </Card>
        ) : mode === "pay" && price !== null ? (
          <AmountEntry price={price} value={amount} onChange={setAmount} />
        ) : (
          <Card className="text-center">
            <CircleSlash className="mx-auto size-7 text-zinc-400" />
            <p className="mt-2 font-semibold">{a && a.status !== "active" ? "Charging for your number is paused" : accessEnded ? "Your access here has ended" : a ? "Your limit is used up for now" : v.charger.public && !v.payments_on ? "Paying to charge is not open here yet" : "This charger is for registered numbers"}</p>
            <p className="mt-1 text-sm text-zinc-500">{a ? `Ask ${v.charger.site_name} if you need more.` : `Ask ${v.charger.site_name} to register ${v.driver.phone}.`}</p>
          </Card>
        )}
        {mode === "pay" && v.test_mode ? <p className="mt-4 text-center text-xs text-zinc-500">Test mode: nothing is collected. Charging stops at the kWh you chose.</p> : null}
        {mode === "pay" && !v.test_mode ? <p className="mt-4 text-center text-xs text-zinc-500">UPI, card or net banking. Anything you do not use comes back to you right after the charge.</p> : null}
      </div>

      {button ? (
        <div className="sticky bottom-[max(1rem,env(safe-area-inset-bottom))] mt-auto">
          <Pill onClick={button.run} disabled={button.disabled || busy !== null || paying !== null || busyOther} busy={busy === "start" || busy === "pay"}>
            {busyOther ? "Someone is charging here" : !plugged && v.availability !== "offline" ? "Plug in your car to continue" : v.availability === "offline" ? "The charger is offline" : button.text}
          </Pill>
        </div>
      ) : null}
    </Screen>
  );
}

function PlugLine({ availability }: { availability: ChargeView["availability"] }) {
  const t =
    availability === "plugged"
      ? { icon: <Check className="size-4" />, text: "Car plugged in", cls: "text-emerald-600 dark:text-emerald-400" }
      : availability === "free"
        ? { icon: <PlugZap className="size-4" />, text: "Plug in your car. The button wakes up once the charger sees it.", cls: "text-zinc-500" }
        : availability === "in_use"
          ? { icon: <Zap className="size-4" />, text: "Someone else is charging here right now.", cls: "text-amber-600" }
          : { icon: <CircleSlash className="size-4" />, text: "The charger is offline right now.", cls: "text-zinc-500" };
  return <p className={cn("mt-3 flex items-center gap-2 px-1 text-sm", t.cls)}>{t.icon}{t.text}</p>;
}
