"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Clock3, LogOut, Plus, Trash2, UserPlus, Users, Wallet, X } from "lucide-react";
import { kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import type { FamilyList, FamilyMember } from "@/lib/charge/driver";
import { phoneText } from "@/lib/charge/phone";
import { cn } from "@/lib/utils";
import { call } from "./api";
import { Banner, Card, Heading, Pill, RoundButton, Screen, TopBar } from "./kit";
import { PctBar } from "./limits-screen";
import { UpiSheet } from "./upi-sheet";

// Family and friends (docs/CHARGE_APP_V5.md phase 7): up to 3 numbers who charge on this driver's account (their registered allowance and
// their wallet). Each member has a name, limits for the day / week / month / overall, optional charging hours, carry-forward of an unused
// daily limit within the week, and extra kWh the owner adds. The owner sees what each one charged (a 14-day chart, kWh this week and month,
// rupees from the wallet this month) and the family's totals. A member sees whose family they are in and their limits, can add money to
// the family wallet, and can leave.

type Form = { id: string | null; phone: string; name: string; daily: string; weekly: string; monthly: string; total: string; from: string; to: string; carry: boolean };
const blank: Form = { id: null, phone: "", name: "", daily: "", weekly: "", monthly: "", total: "", from: "", to: "", carry: false };
const formOf = (m: FamilyMember): Form => ({
  id: m.id,
  phone: m.phone,
  name: m.name ?? "",
  daily: m.daily_kwh?.toString() ?? "",
  weekly: m.weekly_kwh?.toString() ?? "",
  monthly: m.monthly_kwh?.toString() ?? "",
  total: m.total_kwh?.toString() ?? "",
  from: m.hours_from?.slice(0, 5) ?? "",
  to: m.hours_to?.slice(0, 5) ?? "",
  carry: m.carry_forward,
});

/** The family's totals: kWh this month and overall, and rupees from the wallet this month. */
export function familyTotals(members: FamilyMember[]) {
  return members.reduce((t, m) => ({ month: t.month + m.use.used_month, total: t.total + m.use.used_total, spent: t.spent + m.spent_month }), { month: 0, total: 0, spent: 0 });
}

export function FamilyScreen({ initial }: { initial: FamilyList }) {
  const router = useRouter();
  const [f, setF] = React.useState(initial);
  const [form, setForm] = React.useState<Form | null>(null);
  const [extra, setExtra] = React.useState<{ id: string; kwh: string; unit: "kwh" | "rs" } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [topup, setTopup] = React.useState<string>("");
  const [upi, setUpi] = React.useState<{ session: string; mode: "sandbox" | "production"; amount: number; order: string } | null>(null);

  async function post(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    setError(null);
    const r = await call<FamilyList>("/api/c/family", body);
    setBusy(false);
    if (!r.ok) {
      setError(r.data.error ?? "Could not save that.");
      return false;
    }
    setF(r.data);
    setNotice(ok);
    return true;
  }

  async function saveForm() {
    if (!form) return;
    const n = (v: string) => (v.trim() === "" ? null : Number(v));
    const ok = await post(
      { phone: form.phone, name: form.name, daily_kwh: n(form.daily), weekly_kwh: n(form.weekly), monthly_kwh: n(form.monthly), total_kwh: n(form.total), hours_from: form.from || null, hours_to: form.to || null, carry_forward: form.carry },
      form.id ? "Saved." : "Added. They sign in with their own number to charge on your account.",
    );
    if (ok) setForm(null);
  }

  async function signOut() {
    await call("/api/c/sign-out", {});
    router.replace("/");
    router.refresh();
  }

  async function addToFamilyWallet() {
    const amount = Number(topup);
    if (!(amount >= 10)) return setError("Add at least ₹10.");
    setBusy(true);
    setError(null);
    const r = await call<{ test?: boolean; payment_session_id: string; mode: "sandbox" | "production"; amount: number; order_id: string }>("/api/c/topup", { amount, for_owner: true, back: "/family" });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not add money.");
    if (r.data.test) {
      setTopup("");
      return setNotice(`${rupeeText(r.data.amount)} test money added to the family wallet.`);
    }
    setUpi({ session: r.data.payment_session_id, mode: r.data.mode, amount: Number(r.data.amount), order: r.data.order_id });
  }

  const totals = familyTotals(f.members);
  const mine = f.member_of;

  return (
    <Screen>
      <TopBar
        back="/"
        right={
          <RoundButton label="Sign out" onClick={() => void signOut()} className="size-10">
            <LogOut className="size-[18px]" />
          </RoundButton>
        }
      />
      <Heading title="Family and friends" sub={mine ? "You charge on someone else's account." : `Up to ${f.max} numbers can charge on your account.`} />

      <div className="mt-3 space-y-2">
        {error ? <Banner tone="error">{error}</Banner> : null}
        {notice ? <Banner tone="good">{notice}</Banner> : null}
      </div>

      {mine ? (
        <>
          <Card className="mt-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Users className="size-4 text-emerald-500" /> {mine.owner_name ?? phoneText(mine.owner_phone)}&apos;s family
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">{phoneText(mine.owner_phone)}</p>
            <MemberLimits m={mine} />
          </Card>
          <Card className="mt-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Wallet className="size-4 text-emerald-500" /> Add money to the family wallet
            </p>
            <div className="mt-3 flex gap-2">
              {[100, 200, 500].map((c) => (
                <button key={c} type="button" onClick={() => setTopup(String(c))} className={cn("flex-1 rounded-full py-2 text-sm font-medium ring-1", topup === String(c) ? "bg-zinc-900 text-white ring-zinc-900 dark:bg-white dark:text-zinc-900" : "ring-zinc-200 dark:ring-zinc-800")}>
                  {rupeeText(c)}
                </button>
              ))}
            </div>
            <Pill className="mt-3" busy={busy} disabled={!topup} onClick={() => void addToFamilyWallet()}>
              {topup ? `Add ${rupeeText(Number(topup))}` : "Choose an amount"}
            </Pill>
          </Card>
          <button type="button" disabled={busy} onClick={() => void post({ leave: true }, "You left the family.").then((ok) => ok && router.refresh())} className="mt-5 w-full text-center text-sm font-medium text-red-600">
            Leave this family
          </button>
        </>
      ) : (
        <>
          {/* the family's totals */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              ["This month", kwhText(totals.month)],
              ["Overall", kwhText(totals.total)],
              ["Spent this month", rupeeText(totals.spent)],
            ].map(([label, value]) => (
              <Card key={label} className="p-3.5">
                <p className="truncate text-lg font-semibold tabular-nums">{value}</p>
                <p className="text-[11px] text-zinc-500">{label}</p>
              </Card>
            ))}
          </div>

          <div className="mt-4 space-y-3">
            {f.members.map((m) => (
              <Card key={m.id}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold">{m.name ?? phoneText(m.phone)}</p>
                    <p className="text-xs text-zinc-500">
                      {phoneText(m.phone)}
                      {m.signed_up ? "" : " · not signed in yet"}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => setForm(formOf(m))} className="rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-zinc-200 dark:ring-zinc-800">
                      Edit
                    </button>
                    <button type="button" aria-label={`Remove ${m.name ?? m.phone}`} disabled={busy} onClick={() => void post({ remove: m.id }, "Removed.")} className="inline-flex size-8 items-center justify-center rounded-full text-red-600 ring-1 ring-zinc-200 dark:ring-zinc-800">
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
                <Days m={m} />
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <Stat label="This week" value={kwhText(m.use.used_week)} />
                  <Stat label="This month" value={kwhText(m.use.used_month)} />
                  <Stat label="Spent (month)" value={rupeeText(m.spent_month)} />
                </div>
                <MemberLimits m={m} />
                {extra?.id === m.id ? (
                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex h-10 shrink-0 rounded-xl bg-zinc-100 p-1 text-sm dark:bg-zinc-800">
                      {(["kwh", "rs"] as const).map((u) => (
                        <button key={u} type="button" onClick={() => setExtra({ ...extra, unit: u })} className={cn("rounded-lg px-2.5 font-medium", extra.unit === u ? "bg-white shadow-sm dark:bg-zinc-700" : "text-zinc-500")}>
                          {u === "kwh" ? "kWh" : "₹"}
                        </button>
                      ))}
                    </div>
                    <input autoFocus inputMode="decimal" value={extra.kwh} onChange={(e) => setExtra({ ...extra, kwh: e.target.value.replace(/[^\d.]/g, "") })} placeholder={extra.unit === "rs" ? "₹" : "kWh"} className="h-10 min-w-0 flex-1 rounded-xl bg-zinc-100 px-3 text-[15px] outline-none dark:bg-zinc-800" />
                    <button
                      type="button"
                      disabled={busy || !(Number(extra.kwh) > 0)}
                      onClick={() =>
                        void (extra.unit === "rs"
                          ? post({ extra: m.id, rupees: Number(extra.kwh) }, `${rupeeText(Number(extra.kwh))} extra added.`)
                          : post({ extra: m.id, kwh: Number(extra.kwh) }, `${kwhText(Number(extra.kwh))} extra added.`)
                        ).then((ok) => ok && setExtra(null))
                      }
                      className="h-10 rounded-xl bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900"
                    >
                      Add
                    </button>
                    <button type="button" aria-label="Close" onClick={() => setExtra(null)} className="inline-flex size-10 items-center justify-center">
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setExtra({ id: m.id, kwh: "", unit: "kwh" })} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-emerald-600">
                    <Plus className="size-3.5" /> Extra kWh or ₹
                  </button>
                )}
              </Card>
            ))}
          </div>

          {f.members.length < f.max ? (
            <Pill tone="light" className="mt-4" onClick={() => setForm({ ...blank })}>
              <UserPlus className="size-4" /> Add someone
            </Pill>
          ) : null}
          <p className="mt-3 px-1 text-xs text-zinc-500">They charge with your registered allowance and your wallet, within the limits you set here.</p>
        </>
      )}

      {form ? <MemberForm form={form} setForm={setForm} busy={busy} onSave={() => void saveForm()} /> : null}
      {upi ? (
        <UpiSheet
          session={upi.session}
          mode={upi.mode}
          amount={upi.amount}
          onOpened={() => setNotice("Once the payment is in, it shows in the family wallet.")}
          onClose={() => {
            setUpi(null);
            router.refresh();
          }}
        />
      ) : null}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-zinc-50 p-2 dark:bg-zinc-800/60">
      <p className="truncate text-sm font-semibold tabular-nums">{value}</p>
      <p className="text-[10px] text-zinc-500">{label}</p>
    </div>
  );
}

/** kWh per day over the last 14 days, as small bars (the tallest day is full height). */
function Days({ m }: { m: FamilyMember }) {
  const max = Math.max(0.1, ...m.days.map((d) => d.kwh));
  if (m.days.every((d) => d.kwh === 0)) return <p className="mt-3 text-xs text-zinc-500">No charging in the last 14 days.</p>;
  return (
    <div className="mt-3">
      <div className="flex h-14 items-end gap-[3px]" role="img" aria-label={`kWh per day, last 14 days: ${m.days.map((d) => `${d.day} ${d.kwh}`).join(", ")}`}>
        {m.days.map((d) => (
          <div
            key={d.day}
            title={`${new Date(d.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}: ${kwhText(d.kwh)}`}
            className="flex-1 rounded-t-[4px] bg-emerald-500"
            style={{ height: `${d.kwh > 0 ? Math.max(6, (d.kwh / max) * 100) : 2}%`, opacity: d.kwh > 0 ? 1 : 0.25 }}
          />
        ))}
      </div>
      <p className="mt-1 flex justify-between text-[10px] text-zinc-400">
        <span>14 days ago</span>
        <span>Today</span>
      </p>
    </div>
  );
}

function MemberLimits({ m }: { m: FamilyMember }) {
  const none = m.daily_kwh === null && m.weekly_kwh === null && m.monthly_kwh === null && m.total_kwh === null;
  return (
    <div className="mt-3 space-y-3">
      {m.daily_kwh !== null ? <PctBar label={m.carry_forward ? "Today (with carry-forward)" : "Today"} used={m.use.used_today} total={m.use.today_allowance ?? m.daily_kwh} /> : null}
      {m.weekly_kwh !== null ? <PctBar label="This week" used={m.use.used_week} total={m.weekly_kwh} /> : null}
      {m.monthly_kwh !== null ? <PctBar label="This month" used={m.use.used_month} total={m.monthly_kwh} /> : null}
      {m.total_kwh !== null ? <PctBar label="Overall" used={m.use.used_total} total={m.total_kwh} /> : null}
      {m.extra_kwh > 0 ? <PctBar label="Extra kWh" used={m.use.extra_used} total={m.extra_kwh} /> : null}
      {(m.extra_rupees ?? 0) > 0 ? <PctBar label="Extra ₹" used={m.use.extra_rupees_used ?? 0} total={m.extra_rupees ?? 0} unit={rupeeText} /> : null}
      {none ? <p className="text-sm text-zinc-500">No limit.</p> : null}
      {m.hours_from && m.hours_to ? (
        <p className="flex items-center gap-1.5 text-xs text-zinc-500">
          <Clock3 className="size-3.5" /> Charges {m.hours_from.slice(0, 5)} to {m.hours_to.slice(0, 5)}
          {m.use.in_hours ? "" : " · outside these hours now"}
        </p>
      ) : null}
    </div>
  );
}

function MemberForm({ form, setForm, busy, onSave }: { form: Form; setForm: (f: Form | null) => void; busy: boolean; onSave: () => void }) {
  const field = (k: "daily" | "weekly" | "monthly" | "total", label: string) => (
    <label className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <span className="flex items-center gap-2">
        <input
          inputMode="decimal"
          value={form[k]}
          onChange={(e) => setForm({ ...form, [k]: e.target.value.replace(/[^\d.]/g, "") })}
          placeholder="No limit"
          className="h-10 w-24 rounded-xl bg-zinc-100 px-3 text-right text-[15px] tabular-nums outline-none focus:ring-2 focus:ring-emerald-500 dark:bg-zinc-800"
        />
        <span className="w-8 text-xs text-zinc-500">kWh</span>
      </span>
    </label>
  );
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={() => setForm(null)}>
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] dark:bg-zinc-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="text-lg font-semibold">{form.id ? "Edit" : "Add someone"}</p>
          <button type="button" onClick={() => setForm(null)} aria-label="Close" className="inline-flex size-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800">
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-4 space-y-3">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" maxLength={40} className="h-12 w-full rounded-2xl bg-zinc-100 px-4 text-[15px] outline-none focus:ring-2 focus:ring-emerald-500 dark:bg-zinc-800" />
          <input
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            disabled={form.id !== null}
            inputMode="tel"
            placeholder="Phone number"
            className="h-12 w-full rounded-2xl bg-zinc-100 px-4 text-[15px] outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60 dark:bg-zinc-800"
          />
          <p className="pt-1 text-xs font-medium uppercase tracking-wider text-zinc-500">Limits</p>
          {field("daily", "A day")}
          {field("weekly", "A week")}
          {field("monthly", "A month")}
          {field("total", "Overall")}
          <label className="flex items-center justify-between gap-3">
            <span>
              <span className="block text-sm">Carry forward</span>
              <span className="block text-[11px] text-zinc-500">Unused daily kWh can be used later in the week</span>
            </span>
            <input type="checkbox" checked={form.carry} onChange={(e) => setForm({ ...form, carry: e.target.checked })} className="size-5 accent-emerald-500" />
          </label>
          <p className="pt-1 text-xs font-medium uppercase tracking-wider text-zinc-500">Charging hours (optional)</p>
          <div className="flex items-center gap-2">
            <input type="time" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} className="h-11 flex-1 rounded-xl bg-zinc-100 px-3 dark:bg-zinc-800" aria-label="From" />
            <span className="text-sm text-zinc-500">to</span>
            <input type="time" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} className="h-11 flex-1 rounded-xl bg-zinc-100 px-3 dark:bg-zinc-800" aria-label="To" />
          </div>
          <Pill busy={busy} disabled={form.phone.trim().length < 8} onClick={onSave}>
            {form.id ? "Save" : "Add"}
          </Pill>
        </div>
      </div>
    </div>
  );
}
