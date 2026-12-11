"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, LogOut, Phone, RotateCcw, Users, Wallet, Zap } from "lucide-react";
import { kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import { phoneText } from "@/lib/charge/phone";
import type { AccountSite, Balance, ChargeAccount } from "@/lib/charge/driver";
import { call } from "./api";
import { AmountEntry, amountTotals, KWH_MAX, type Amount } from "./amount-entry";
import { loadCashfree } from "./cashfree-checkout";
import { Banner, Card, Heading, LimitBar, Pill, Screen, TopBar } from "./kit";
import { InstallHint } from "./install-hint";

// Limits (docs/CHARGE_APP_V4.md), laid out like a usage page: per site the registered allowance as bars, the kWh balance with "Add balance"
// and "Refund unused", and in a family the shared allowance and balance with the member's own daily limit. Buying kWh opens the same amount
// entry as paying for a charge; Cashfree comes back here with ?order=... and the page waits for the payment.

type Buy = { site: AccountSite; forOwner: boolean };

export function LimitsScreen({ account, order }: { account: ChargeAccount; order: string | null }) {
  const router = useRouter();
  const [buy, setBuy] = React.useState<Buy | null>(null);
  const [amount, setAmount] = React.useState<Amount>({ by: "amount", value: "" });
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [paying, setPaying] = React.useState<string | null>(order);
  const [asking, setAsking] = React.useState<string | null>(null);

  // back from the payment page: wait for the payment, then show the new balance
  React.useEffect(() => {
    if (!paying) return;
    let stop = false;
    let tries = 0;
    async function check() {
      const r = await call<{ status: string; kwh?: number }>(`/api/c/pay/status?order=${encodeURIComponent(paying!)}`);
      if (stop) return;
      tries++;
      const done = r.ok && r.data.status === "paid";
      const failed = (r.ok && (r.data.status === "failed" || r.data.status === "expired")) || tries > 40;
      if (done || failed) {
        setPaying(null);
        window.history.replaceState(null, "", window.location.pathname);
        if (done) {
          setNotice(`${r.data.kwh ? kwhText(r.data.kwh) : "kWh"} added to the balance.`);
          router.refresh();
        } else setError(tries > 40 ? "The payment has not come in yet. If money was taken, it comes back to you automatically." : "The payment did not go through. Nothing was taken.");
      } else setTimeout(check, 3_000);
    }
    void check();
    return () => {
      stop = true;
    };
  }, [paying, router]);

  const price = buy ? (buy.forOwner ? buy.site.owner_unit_price : buy.site.unit_price) : null;
  const totals = price !== null ? amountTotals(amount, price) : null;

  async function pay() {
    if (!buy || !totals?.valid) return;
    setBusy("pay");
    setError(null);
    const q = amount.by === "kwh" ? { kwh: Number(amount.value) } : { amount: Number(amount.value) };
    const r = await call<{ payment_session_id: string; mode: "sandbox" | "production"; test?: boolean; kwh: number }>("/api/c/topup", {
      site: buy.site.site_id,
      for_owner: buy.forOwner,
      ...q,
    });
    if (!r.ok) {
      setBusy(null);
      return setError(r.data.error ?? "Could not start the payment.");
    }
    if (r.data.test) {
      setBusy(null);
      setBuy(null);
      setAmount({ by: "amount", value: "" });
      setNotice(`${kwhText(r.data.kwh)} added to the balance (test, nothing collected).`);
      return router.refresh();
    }
    try {
      const Cashfree = await loadCashfree();
      await Cashfree({ mode: r.data.mode }).checkout({ paymentSessionId: r.data.payment_session_id, redirectTarget: "_self" });
    } catch {
      setBusy(null);
      setError("The payment page could not be opened. Try again.");
    }
  }

  async function refund(site: AccountSite) {
    setBusy(`refund:${site.site_id}`);
    setError(null);
    const r = await call<{ kwh: number }>("/api/c/topup/refund", { site: site.site_id });
    setBusy(null);
    setAsking(null);
    if (!r.ok) return setError(r.data.error ?? "Could not ask for the refund.");
    setNotice(
      site.test_mode
        ? "Test balance closed. Nothing was collected, so nothing goes back."
        : `The unused ${kwhText(r.data.kwh)} goes back to the account you paid from within a few minutes. Banks take up to 5–7 days to show it.`,
    );
    router.refresh();
  }

  async function signOut() {
    setBusy("signout");
    await call("/api/c/sign-out", {});
    window.location.href = "/";
  }

  // buying kWh: the amount screen, like paying for a charge
  if (buy && price !== null && totals) {
    const owner = buy.forOwner ? account.family?.owner_phone : null;
    return (
      <Screen>
        <TopBar back={() => (busy ? undefined : setBuy(null))} />
        <Heading className="mt-4" title="Add balance" sub={`${buy.site.site_name}${owner ? ` · for ${phoneText(owner)}` : ""} · ${rupeeText(price)}/kWh`} />
        {error ? (
          <div className="mt-3">
            <Banner tone="error">{error}</Banner>
          </div>
        ) : null}
        <div className="flex flex-1 flex-col justify-center py-6">
          <AmountEntry price={price} value={amount} onChange={setAmount} maxKwh={KWH_MAX} />
          <p className="mt-4 text-center text-xs text-zinc-500">
            {buy.site.test_mode
              ? "Test mode: nothing is collected."
              : "Use it at any charger of this site you may use. Ask for the unused part back at any time; it goes back to the account you paid from."}
          </p>
        </div>
        <div className="sticky bottom-[max(1rem,env(safe-area-inset-bottom))] mt-auto">
          <Pill onClick={() => void pay()} disabled={!totals.valid} busy={busy === "pay"}>
            {!totals.valid ? "Enter how much to add" : buy.site.test_mode ? `Add ${kwhText(totals.kwh)}` : `Pay ${rupeeText(totals.amount)}`}
          </Pill>
        </div>
      </Screen>
    );
  }

  const fam = account.family;
  return (
    <Screen>
      <TopBar back="/" />
      <Heading className="mt-4" title="Limits" sub="What you can charge, and kWh you bought ahead." />

      <div className="mt-3 space-y-2">
        {notice ? <Banner tone="good">{notice}</Banner> : null}
        {error ? <Banner tone="error">{error}</Banner> : null}
        {paying ? <Banner tone="plain">Waiting for your payment… this takes a few seconds after you pay.</Banner> : null}
      </div>

      {fam ? (
        <Card className="mt-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Users className="size-4 text-emerald-500" /> In {phoneText(fam.owner_phone)}&apos;s family
          </div>
          <div className="mt-3">
            {fam.daily_kwh !== null ? (
              <LimitBar label="Your limit today" used={fam.used_today} total={fam.daily_kwh} />
            ) : (
              <p className="text-sm text-zinc-500">No daily limit on the family account. Charged today: {kwhText(fam.used_today)}.</p>
            )}
          </div>
        </Card>
      ) : null}

      {account.sites.length === 0 ? (
        <Card className="mt-4 text-center">
          <Zap className="mx-auto size-7 text-zinc-400" />
          <p className="mt-2 font-semibold">No sites yet</p>
          <p className="mt-1 text-sm text-zinc-500">Scan the QR code at a charger. Its site shows up here, where you can buy kWh ahead.</p>
        </Card>
      ) : (
        account.sites.map((s) => (
          <SiteCard
            key={s.site_id}
            s={s}
            family={fam !== null}
            busy={busy}
            asking={asking === s.site_id}
            onAsk={() => setAsking(asking === s.site_id ? null : s.site_id)}
            onRefund={() => void refund(s)}
            onBuy={(forOwner) => {
              setError(null);
              setNotice(null);
              setAmount({ by: "amount", value: "" });
              setBuy({ site: s, forOwner });
            }}
          />
        ))
      )}

      <p className="mt-6 px-1 text-xs font-semibold tracking-wide text-zinc-500 uppercase">Account</p>
      <Card className="mt-2 divide-y divide-zinc-100 p-0 dark:divide-zinc-800">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Phone className="size-4 text-zinc-400" />
          <span className="flex-1 text-sm">{phoneText(account.phone)}</span>
        </div>
        <Link href="/family" className="flex items-center gap-3 px-4 py-3.5">
          <Users className="size-4 text-zinc-400" />
          <span className="flex-1 text-sm">{fam ? "Your family" : account.members > 0 ? `Family and friends · ${account.members}` : "Family and friends"}</span>
          <ChevronRight className="size-4 text-zinc-400" />
        </Link>
        <button type="button" onClick={() => void signOut()} disabled={busy === "signout"} className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-red-600">
          <LogOut className="size-4" />
          <span className="flex-1 text-sm">Sign out</span>
        </button>
      </Card>
      <div className="mt-4">
        <InstallHint />
      </div>
    </Screen>
  );
}

function SiteCard({
  s,
  family,
  busy,
  asking,
  onAsk,
  onRefund,
  onBuy,
}: {
  s: AccountSite;
  family: boolean;
  busy: string | null;
  asking: boolean;
  onAsk: () => void;
  onRefund: () => void;
  onBuy: (forOwner: boolean) => void;
}) {
  const a = s.access;
  const oa = s.owner_access;
  const canBuy = s.can_buy && s.unit_price !== null;
  return (
    <Card className="mt-4">
      <p className="text-[17px] font-semibold">{s.site_name}</p>

      {a ? (
        <Section title={a.status === "active" ? "Registered allowance" : "Registered allowance · paused"}>
          {a.daily_kwh !== null ? <LimitBar label="Today" used={a.use?.used_today ?? 0} total={a.daily_kwh} /> : null}
          {a.monthly_kwh !== null ? <LimitBar label="This month" used={a.use?.used_month ?? 0} total={a.monthly_kwh} /> : null}
          {a.daily_kwh === null && a.monthly_kwh === null ? <p className="text-sm text-zinc-500">No limit.</p> : null}
          {a.billing === "statement" && a.price_per_kwh !== null ? <p className="text-xs text-zinc-500">Billed by the site at {rupeeText(a.price_per_kwh)}/kWh.</p> : null}
        </Section>
      ) : null}

      {oa ? (
        <Section title="Family allowance (shared)">
          {oa.daily_kwh !== null ? <LimitBar label="Today" used={oa.use?.used_today ?? 0} total={oa.daily_kwh} /> : null}
          {oa.monthly_kwh !== null ? <LimitBar label="This month" used={oa.use?.used_month ?? 0} total={oa.monthly_kwh} /> : null}
          {oa.daily_kwh === null && oa.monthly_kwh === null ? <p className="text-sm text-zinc-500">No limit.</p> : null}
        </Section>
      ) : null}

      {canBuy || s.balance.bought > 0 ? (
        <Section title="Your balance">
          <BalanceLine b={s.balance} price={s.unit_price} />
          {canBuy ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Pill className="h-11 text-sm" onClick={() => onBuy(false)}>
                <Wallet className="size-4" /> Add balance
              </Pill>
              <Pill className="h-11 text-sm" tone="light" onClick={onAsk} disabled={s.balance.available < 0.01 || busy !== null}>
                <RotateCcw className="size-4" /> Refund unused
              </Pill>
            </div>
          ) : null}
          {asking ? (
            <div className="mt-3 rounded-2xl bg-zinc-50 p-3 text-sm dark:bg-zinc-800/60">
              <p>
                Give back the unused {kwhText(s.balance.available)}
                {s.unit_price !== null && !s.test_mode ? ` (about ${rupeeText(s.balance.available * s.unit_price)})` : ""}? It goes back to the account you paid from.
              </p>
              <Pill className="mt-3 h-11 text-sm" tone="danger" onClick={onRefund} busy={busy === `refund:${s.site_id}`}>
                Yes, refund it
              </Pill>
            </div>
          ) : null}
        </Section>
      ) : null}

      {family && s.owner_balance && (s.owner_balance.bought > 0 || s.owner_unit_price !== null) ? (
        <Section title="Family balance">
          <BalanceLine b={s.owner_balance} price={s.owner_unit_price} />
          {s.can_buy && s.owner_unit_price !== null ? (
            <Pill className="mt-3 h-11 text-sm" tone="light" onClick={() => onBuy(true)}>
              <Wallet className="size-4" /> Top up the family balance
            </Pill>
          ) : null}
        </Section>
      ) : null}

      {!a && !oa && !canBuy && s.balance.bought === 0 ? <p className="mt-2 text-sm text-zinc-500">Nothing to manage here yet.</p> : null}
      {s.test_mode ? <p className="mt-3 text-xs text-zinc-500">Test mode at this site: nothing is collected.</p> : null}
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 space-y-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
      <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">{title}</p>
      {children}
    </div>
  );
}

function BalanceLine({ b, price }: { b: Balance; price: number | null }) {
  return (
    <div>
      <p className="text-3xl font-semibold tracking-tight tabular-nums">{kwhText(b.available)}</p>
      <p className="mt-0.5 text-xs text-zinc-500">
        {[
          b.bought > 0 ? `${kwhText(b.used)} used of ${kwhText(b.bought)} bought` : "Nothing bought yet",
          b.reserved > 0.01 ? `${kwhText(b.reserved)} held for a charge` : null,
          price !== null ? `${rupeeText(price)}/kWh` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {b.returning > 0.01 ? <p className="mt-1 text-xs text-amber-600">{kwhText(b.returning)} on the way back to you</p> : null}
    </div>
  );
}
