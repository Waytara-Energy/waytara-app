"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, ChevronRight, LogOut, Phone, Plus, Users, Wallet } from "lucide-react";
import { kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import { phoneText } from "@/lib/charge/phone";
import type { ChargeAccount, Wallet as WalletT } from "@/lib/charge/driver";
import { call } from "./api";
import { loadCashfree } from "./cashfree-checkout";
import { Banner, Card, Heading, LimitBar, Pill, Screen, TopBar } from "./kit";
import { InstallHint } from "./install-hint";

// Wallet and limits (docs/CHARGE_APP_V5.md). An interim screen on the v5 model until the wallet page (phase 5) and the limits page (phase 6) are
// built: the rupee wallet with Add money / Take out, registered allowances as bars, and the family one is in with the member's own limits.
// Cashfree comes back here with ?order=... and the page waits for the payment.

const CHIPS = [100, 200, 500, 1000];

export function LimitsScreen({ account, order }: { account: ChargeAccount; order: string | null }) {
  const router = useRouter();
  const [panel, setPanel] = React.useState<"add" | "add_owner" | "withdraw" | null>(null);
  const [value, setValue] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [paying, setPaying] = React.useState<string | null>(order);

  // back from the payment page: wait for the payment, then show the new balance
  React.useEffect(() => {
    if (!paying) return;
    let stop = false;
    let tries = 0;
    async function check() {
      const r = await call<{ status: string }>(`/api/c/pay/status?order=${encodeURIComponent(paying!)}`);
      if (stop) return;
      tries++;
      const done = r.ok && r.data.status === "paid";
      const failed = (r.ok && (r.data.status === "failed" || r.data.status === "expired")) || tries > 40;
      if (done || failed) {
        setPaying(null);
        window.history.replaceState(null, "", window.location.pathname);
        if (done) {
          setNotice("Money added to your wallet.");
          router.refresh();
        } else
          setError(
            tries > 40
              ? "The payment has not come in yet. If money was taken, it comes back to you automatically."
              : "The payment did not go through. Nothing was taken.",
          );
      } else setTimeout(check, 3_000);
    }
    void check();
    return () => {
      stop = true;
    };
  }, [paying, router]);

  const w = account.wallet;
  const amount = Math.round(Number(value) * 100) / 100;
  const free = Math.max(0, w.balance - w.held);
  const adding = panel === "add" || panel === "add_owner";
  const valid = adding ? amount >= 10 && amount <= 10000 : amount >= 1 && amount <= free;

  async function submit() {
    if (!valid || !panel) return;
    setBusy(panel);
    setError(null);
    if (panel === "withdraw") {
      const r = await call<{ test: boolean }>("/api/c/wallet", {
        withdraw: amount,
      });
      setBusy(null);
      if (!r.ok) return setError(r.data.error ?? "Could not take the money out.");
      setPanel(null);
      setValue("");
      setNotice(
        r.data.test
          ? `${rupeeText(amount)} taken out (test money, nothing goes to a bank).`
          : `${rupeeText(amount)} goes back to the account you paid from within a few minutes. Banks take up to 5–7 days to show it.`,
      );
      return router.refresh();
    }
    const r = await call<{
      payment_session_id: string;
      mode: "sandbox" | "production";
      test?: boolean;
    }>("/api/c/topup", { amount, for_owner: panel === "add_owner" });
    if (!r.ok) {
      setBusy(null);
      return setError(r.data.error ?? "Could not start the payment.");
    }
    if (r.data.test) {
      setBusy(null);
      setPanel(null);
      setValue("");
      setNotice(`${rupeeText(amount)} added${panel === "add_owner" ? " to the family wallet" : ""} (test money, nothing collected).`);
      return router.refresh();
    }
    try {
      const Cashfree = await loadCashfree();
      await Cashfree({ mode: r.data.mode }).checkout({
        paymentSessionId: r.data.payment_session_id,
        redirectTarget: "_self",
      });
    } catch {
      setBusy(null);
      setError("The payment page could not be opened. Try again.");
    }
  }

  async function signOut() {
    setBusy("signout");
    await call("/api/c/sign-out", {});
    window.location.href = "/";
  }

  const entry = (
    <div className="mt-3 rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
      <label className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-2xl font-semibold dark:bg-zinc-900">
        <span className="text-zinc-400">₹</span>
        <input
          inputMode="decimal"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, "").slice(0, 8))}
          placeholder="0"
          className="w-full bg-transparent outline-none"
          aria-label={adding ? "Amount to add" : "Amount to take out"}
        />
      </label>
      {adding ? (
        <div className="mt-2 flex gap-2">
          {CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setValue(String(c))}
              className="flex-1 rounded-full bg-white py-1.5 text-sm font-medium dark:bg-zinc-900"
            >
              {rupeeText(c)}
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-xs text-zinc-500">Up to {rupeeText(free)} now. It goes back to the account you paid from.</p>
      )}
      <Pill className="mt-3 h-11 text-sm" onClick={() => void submit()} disabled={!valid} busy={busy === panel}>
        {adding
          ? valid
            ? w.live
              ? `Pay ${rupeeText(amount)}`
              : `Add ${rupeeText(amount)}`
            : "Add ₹10 or more"
          : valid
            ? `Take out ${rupeeText(amount)}`
            : "Enter how much"}
      </Pill>
    </div>
  );

  const fam = account.family;
  return (
    <Screen>
      <TopBar back="/" />
      <Heading className="mt-4" title="Wallet and limits" sub="Your money for charging, and what you may charge." />

      <div className="mt-3 space-y-2">
        {notice ? <Banner tone="good">{notice}</Banner> : null}
        {error ? <Banner tone="error">{error}</Banner> : null}
        {paying ? <Banner tone="plain">Waiting for your payment… this takes a few seconds after you pay.</Banner> : null}
      </div>

      <Card className="mt-4">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Wallet className="size-4 text-emerald-500" /> Wallet
        </div>
        <WalletLine w={w} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Pill className="h-11 text-sm" onClick={() => setPanel(panel === "add" ? null : "add")}>
            <Plus className="size-4" /> Add money
          </Pill>
          <Pill className="h-11 text-sm" tone="light" onClick={() => setPanel(panel === "withdraw" ? null : "withdraw")} disabled={free < 1}>
            <ArrowDownToLine className="size-4" /> Take out
          </Pill>
        </div>
        {panel === "add" || panel === "withdraw" ? entry : null}
        {!w.live ? <p className="mt-3 text-xs text-zinc-500">Test money for now: nothing is collected.</p> : null}
      </Card>

      {fam ? (
        <Card className="mt-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Users className="size-4 text-emerald-500" /> In {phoneText(fam.owner_phone)}&apos;s family
          </div>
          <div className="mt-3 space-y-3">
            {fam.daily_kwh !== null ? <LimitBar label="Today" used={fam.use.used_today} total={fam.use.today_allowance ?? fam.daily_kwh} /> : null}
            {fam.weekly_kwh !== null ? <LimitBar label="This week" used={fam.use.used_week} total={fam.weekly_kwh} /> : null}
            {fam.monthly_kwh !== null ? <LimitBar label="This month" used={fam.use.used_month} total={fam.monthly_kwh} /> : null}
            {fam.total_kwh !== null ? <LimitBar label="Overall" used={fam.use.used_total} total={fam.total_kwh} /> : null}
            {fam.daily_kwh === null && fam.weekly_kwh === null && fam.monthly_kwh === null && fam.total_kwh === null ? (
              <p className="text-sm text-zinc-500">No limit on the family account. Charged today: {kwhText(fam.use.used_today)}.</p>
            ) : null}
            {fam.use.extra_left > 0.01 ? (
              <p className="text-xs text-zinc-500">{kwhText(fam.use.extra_left)} extra to use once a limit is reached.</p>
            ) : null}
            {fam.hours_from && fam.hours_to ? (
              <p className="text-xs text-zinc-500">
                Allowed from {fam.hours_from} to {fam.hours_to}.
              </p>
            ) : null}
            <p className="text-xs text-zinc-500">Family wallet: {rupeeText(fam.owner_wallet.available)} you can use.</p>
          </div>
          <Pill className="mt-3 h-11 text-sm" tone="light" onClick={() => setPanel(panel === "add_owner" ? null : "add_owner")}>
            <Plus className="size-4" /> Add money to the family wallet
          </Pill>
          {panel === "add_owner" ? entry : null}
        </Card>
      ) : null}

      {account.access.map((a) => (
        <Card key={a.site_id} className="mt-4">
          <p className="text-[17px] font-semibold">{a.site_name}</p>
          <p className="mt-0.5 text-xs text-zinc-500">{a.status === "active" ? "Registered allowance" : "Registered allowance · paused"}</p>
          <div className="mt-3 space-y-3">
            {a.daily_kwh !== null ? <LimitBar label="Today" used={a.use?.used_today ?? 0} total={a.daily_kwh} /> : null}
            {a.monthly_kwh !== null ? <LimitBar label="This month" used={a.use?.used_month ?? 0} total={a.monthly_kwh} /> : null}
            {a.daily_kwh === null && a.monthly_kwh === null ? <p className="text-sm text-zinc-500">No limit.</p> : null}
            {a.billing === "statement" && a.price_per_kwh !== null ? (
              <p className="text-xs text-zinc-500">Billed by the site at {rupeeText(a.price_per_kwh)}/kWh.</p>
            ) : null}
          </div>
        </Card>
      ))}

      <p className="mt-6 px-1 text-xs font-semibold tracking-wide text-zinc-500 uppercase">Account</p>
      <Card className="mt-2 divide-y divide-zinc-100 p-0 dark:divide-zinc-800">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Phone className="size-4 text-zinc-400" />
          <span className="flex-1 text-sm">
            {account.driver.name ? `${account.driver.name} · ` : ""}
            {phoneText(account.driver.phone)}
          </span>
        </div>
        <Link href="/family" className="flex items-center gap-3 px-4 py-3.5">
          <Users className="size-4 text-zinc-400" />
          <span className="flex-1 text-sm">
            {fam ? "Your family" : account.members > 0 ? `Family and friends · ${account.members}` : "Family and friends"}
          </span>
          <ChevronRight className="size-4 text-zinc-400" />
        </Link>
        <button
          type="button"
          onClick={() => void signOut()}
          disabled={busy === "signout"}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-red-600"
        >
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

function WalletLine({ w }: { w: WalletT }) {
  return (
    <div className="mt-2">
      <p className="text-3xl font-semibold tracking-tight tabular-nums">{rupeeText(w.balance)}</p>
      <p className="mt-0.5 text-xs text-zinc-500">
        {[
          w.held > 0.009 ? `${rupeeText(w.held)} held for a charge` : null,
          w.postpaid_room > 0 ? `${rupeeText(w.postpaid_room)} pay as you go` : null,
          `${rupeeText(w.available)} to spend`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </div>
  );
}
