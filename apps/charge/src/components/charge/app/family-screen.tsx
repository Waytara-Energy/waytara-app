"use client";

import * as React from "react";
import Link from "next/link";
import { Pencil, Trash2, UserPlus, Users, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { kwhText } from "@/lib/ev";
import { phoneText } from "@/lib/charge/phone";
import type { FamilyList } from "@/lib/charge/driver";
import { call } from "./api";
import { Banner, Card, Heading, LimitBar, Pill, Screen, TopBar } from "./kit";

// Family and friends (docs/CHARGE_APP_V5.md; the full page with every limit and analytics is phase 7): up to 3 numbers who charge with your
// registered allowance and your wallet, each with no limit or a daily kWh limit here. They sign in with their own number; a member sees whose
// family they are in, can add money to its wallet and can leave.

type Member = FamilyList["members"][number];
type Form = { id: string | null; phone: string; name: string; limited: boolean; daily: string };
const EMPTY: Form = { id: null, phone: "", name: "", limited: false, daily: "10" };

export function FamilyScreen({ initial }: { initial: FamilyList }) {
  const [f, setF] = React.useState(initial);
  const [form, setForm] = React.useState<Form | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState<string | null>(null);

  async function post(body: Record<string, unknown>, key: string): Promise<boolean> {
    setBusy(key);
    setError(null);
    const r = await call<FamilyList>("/api/c/family", body);
    setBusy(null);
    if (!r.ok) {
      setError(r.data.error ?? "Could not save that. Try again.");
      return false;
    }
    if (r.data.phone) setF(r.data);
    return true;
  }

  async function save() {
    if (!form) return;
    const daily = form.limited ? Number(form.daily) : null;
    if (form.limited && !(daily !== null && daily >= 1 && daily <= 200)) return setError("Choose a daily limit between 1 and 200 kWh.");
    if (await post({ phone: form.phone, name: form.name, daily_kwh: daily }, "save")) setForm(null);
  }

  // in someone's family: what they share with you, and leaving
  if (f.member_of) {
    const m = f.member_of;
    return (
      <Screen>
        <TopBar back="/" />
        <Heading className="mt-4" title="Your family" sub={`You charge on ${phoneText(m.owner_phone)}'s account.`} />
        {error ? (
          <div className="mt-3">
            <Banner tone="error">{error}</Banner>
          </div>
        ) : null}
        <Card className="mt-4">
          <div className="flex items-center gap-3">
            <Avatar name={m.name} phone={m.owner_phone} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium">{phoneText(m.owner_phone)}</p>
              <p className="truncate text-xs text-zinc-500">Added you{m.name ? ` as ${m.name}` : ""}</p>
            </div>
          </div>
          <div className="mt-4">
            {m.daily_kwh !== null ? (
              <LimitBar label="Your limit today" used={m.use.used_today} total={m.use.today_allowance ?? m.daily_kwh} />
            ) : (
              <p className="text-sm text-zinc-500">No daily limit. Charged today: {kwhText(m.use.used_today)}.</p>
            )}
          </div>
        </Card>
        <Card className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          At a charger, pick <b className="font-medium text-zinc-900 dark:text-zinc-100">Family</b> or <b className="font-medium text-zinc-900 dark:text-zinc-100">Family wallet</b>. You can also add money to the
          family wallet from Wallet and limits.
        </Card>
        <div className="mt-auto space-y-2 pt-6">
          <Link
            href="/limits"
            className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-zinc-900 text-[15px] font-medium text-white dark:bg-white dark:text-zinc-900"
          >
            <Wallet className="size-4" /> Add money to the family wallet
          </Link>
          {confirm === "leave" ? (
            <Pill tone="danger" onClick={() => void post({ leave: true }, "leave")} busy={busy === "leave"}>
              Yes, leave this family
            </Pill>
          ) : (
            <Pill tone="light" onClick={() => setConfirm("leave")}>
              Leave family
            </Pill>
          )}
        </div>
      </Screen>
    );
  }

  // adding or changing someone
  if (form) {
    return (
      <Screen>
        <TopBar back={() => (busy ? undefined : setForm(null))} />
        <Heading className="mt-4" title={form.id ? "Change limit" : "Add someone"} sub="They sign in with this number and charge on your account." />
        {error ? (
          <div className="mt-3">
            <Banner tone="error">{error}</Banner>
          </div>
        ) : null}
        <Card className="mt-4 space-y-4">
          <label className="block">
            <span className="text-xs text-zinc-500">Phone number</span>
            <div className="mt-1.5 flex h-12 items-center gap-2 rounded-full bg-zinc-100 px-4 dark:bg-zinc-800">
              <span className="text-sm text-zinc-500">+91</span>
              <input
                inputMode="tel"
                autoComplete="off"
                disabled={form.id !== null}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/[^\d +]/g, "").slice(0, 16) })}
                placeholder="98765 43210"
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none disabled:text-zinc-500"
              />
            </div>
          </label>
          <label className="block">
            <span className="text-xs text-zinc-500">Name (optional)</span>
            <input
              value={form.name}
              maxLength={40}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Priya"
              className="mt-1.5 h-12 w-full rounded-full bg-zinc-100 px-4 text-[15px] outline-none dark:bg-zinc-800"
            />
          </label>
          <div>
            <span className="text-xs text-zinc-500">Limit</span>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-full bg-zinc-100 p-1 dark:bg-zinc-800" role="radiogroup">
              {[
                [false, "No limit"],
                [true, "Daily limit"],
              ].map(([v, t]) => (
                <button
                  key={String(v)}
                  type="button"
                  role="radio"
                  aria-checked={form.limited === v}
                  onClick={() => setForm({ ...form, limited: v as boolean })}
                  className={cn("h-10 rounded-full text-sm font-medium transition", form.limited === v ? "bg-white shadow-sm dark:bg-zinc-950" : "text-zinc-500")}
                >
                  {t as string}
                </button>
              ))}
            </div>
            {form.limited ? (
              <div className="mt-3 flex items-center gap-2">
                <input
                  inputMode="decimal"
                  value={form.daily}
                  onChange={(e) => setForm({ ...form, daily: e.target.value.replace(/[^\d.]/g, "").slice(0, 5) })}
                  className="h-12 w-24 rounded-full bg-zinc-100 px-4 text-center text-[15px] tabular-nums outline-none dark:bg-zinc-800"
                  aria-label="kWh a day"
                />
                <span className="text-sm text-zinc-500">kWh a day</span>
              </div>
            ) : (
              <p className="mt-2 text-xs text-zinc-500">They can use all of your allowance and wallet.</p>
            )}
          </div>
        </Card>
        <div className="sticky bottom-[max(1rem,env(safe-area-inset-bottom))] mt-auto pt-6">
          <Pill onClick={() => void save()} disabled={form.phone.replace(/\D/g, "").length < 10} busy={busy === "save"}>
            {form.id ? "Save" : "Add"}
          </Pill>
        </div>
      </Screen>
    );
  }

  const full = f.members.length >= f.max;
  return (
    <Screen>
      <TopBar back="/" />
      <Heading className="mt-4" title="Family and friends" sub={`Up to ${f.max} people can charge with your allowance and wallet.`} />
      {error ? (
        <div className="mt-3">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}

      {f.members.length === 0 ? (
        <Card className="mt-4 text-center">
          <Users className="mx-auto size-7 text-zinc-400" />
          <p className="mt-2 font-semibold">No one yet</p>
          <p className="mt-1 text-sm text-zinc-500">Add a phone number. They sign in with it and pick Family at the charger.</p>
        </Card>
      ) : (
        <ul className="mt-4 space-y-2">
          {f.members.map((m) => (
            <MemberRow
              key={m.id}
              m={m}
              confirming={confirm === m.id}
              busy={busy === `remove:${m.id}`}
              onEdit={() => {
                setError(null);
                setForm({ id: m.id, phone: m.phone.replace(/^\+91/, ""), name: m.name ?? "", limited: m.daily_kwh !== null, daily: String(m.daily_kwh ?? 10) });
              }}
              onRemove={() => (confirm === m.id ? void post({ remove: m.id }, `remove:${m.id}`).then(() => setConfirm(null)) : setConfirm(m.id))}
            />
          ))}
        </ul>
      )}

      <p className="mt-4 px-1 text-xs text-zinc-500">
        {f.members.length} of {f.max} added. Removing someone stops their charging on your account at once.
      </p>

      <div className="sticky bottom-[max(1rem,env(safe-area-inset-bottom))] mt-auto pt-6">
        <Pill
          onClick={() => {
            setError(null);
            setForm(EMPTY);
          }}
          disabled={full}
        >
          <UserPlus className="size-4" /> {full ? `${f.max} people added` : "Add someone"}
        </Pill>
      </div>
    </Screen>
  );
}

function MemberRow({ m, confirming, busy, onEdit, onRemove }: { m: Member; confirming: boolean; busy: boolean; onEdit: () => void; onRemove: () => void }) {
  return (
    <Card as="li" className="p-3 pr-3.5">
      <div className="flex items-center gap-3">
        <Avatar name={m.name} phone={m.phone} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium">{m.name ?? phoneText(m.phone)}</p>
          <p className="truncate text-xs text-zinc-500">
            {[m.name ? phoneText(m.phone) : null, m.daily_kwh !== null ? `${kwhText(m.daily_kwh)} a day` : "No limit", m.signed_up ? null : "Not signed in yet"].filter(Boolean).join(" · ")}
          </p>
        </div>
        <button type="button" onClick={onEdit} aria-label={`Change ${m.name ?? m.phone}`} className="flex size-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
          <Pencil className="size-4" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          aria-label={confirming ? "Confirm remove" : `Remove ${m.name ?? m.phone}`}
          className={cn(
            "flex h-9 items-center justify-center rounded-full text-sm transition",
            confirming ? "bg-red-600 px-3 font-medium text-white" : "size-9 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800",
          )}
        >
          {confirming ? "Remove" : <Trash2 className="size-4" />}
        </button>
      </div>
      {m.daily_kwh !== null ? (
        <div className="mt-3 px-1">
          <LimitBar label="Today" used={m.use.used_today} total={m.use.today_allowance ?? m.daily_kwh} />
        </div>
      ) : null}
    </Card>
  );
}

function Avatar({ name, phone }: { name: string | null; phone: string }) {
  const t = name?.trim() ? name.trim()[0]!.toUpperCase() : phone.slice(-2);
  return (
    <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-base font-semibold text-violet-600 dark:bg-violet-950/50 dark:text-violet-300">
      {t}
    </span>
  );
}
