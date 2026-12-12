"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronRight, Clock3, Gauge, LogOut, Mail, Phone, Smartphone, User, Users, Wallet } from "lucide-react";
import { rupeeText } from "@waytara/charge/money";
import type { Profile } from "@/lib/charge/driver";
import { phoneText } from "@/lib/charge/phone";
import { cn } from "@/lib/utils";
import { call } from "./api";
import { isStandalone } from "./install-hint";
import { Banner, Card, Heading, Pill, RoundButton, Screen, TopBar } from "./kit";
import { usePush } from "./use-push";

// Settings and profile (docs/CHARGE_APP_V5.md phase 9): name and e-mail, the phone number signed in with, notifications on this phone,
// adding the app to the home screen, the other screens, and signing out (also the icon at the top).

export function ProfileScreen({ p }: { p: Profile }) {
  const router = useRouter();
  const [name, setName] = React.useState(p.driver.name ?? "");
  const [email, setEmail] = React.useState(p.driver.email ?? "");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const push = usePush();
  const [installed, setInstalled] = React.useState(false);
  React.useEffect(() => {
    const t = setTimeout(() => setInstalled(isStandalone()), 0);
    return () => clearTimeout(t);
  }, []);

  const changed = name.trim() !== (p.driver.name ?? "") || email.trim().toLowerCase() !== (p.driver.email ?? "");
  async function save() {
    setBusy(true);
    setError(null);
    const r = await call("/api/c/profile", { name: name.trim() || null, email: email.trim() || null });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not save.");
    setNotice("Saved.");
    router.refresh();
  }
  async function signOut() {
    await call("/api/c/sign-out", {});
    router.replace("/");
    router.refresh();
  }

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
      <div className="mt-4 flex items-center gap-4">
        <span className="flex size-16 items-center justify-center rounded-full bg-emerald-500 text-2xl font-semibold text-white">{(p.driver.name ?? "W").slice(0, 1).toUpperCase()}</span>
        <Heading className="mt-0" title={p.driver.name ?? "Your profile"} sub={`Charging with WayTara since ${new Date(p.driver.since).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}`} />
      </div>

      <div className="mt-3 space-y-2">
        {error ? <Banner tone="error">{error}</Banner> : null}
        {notice ? <Banner tone="good">{notice}</Banner> : null}
      </div>

      <Card className="mt-3 space-y-3">
        <label className="flex items-center gap-3">
          <User className="size-4 text-zinc-400" />
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Your name" aria-label="Name" className="h-11 flex-1 rounded-xl bg-zinc-100 px-3 text-[15px] outline-none focus:ring-2 focus:ring-emerald-500 dark:bg-zinc-800" />
        </label>
        <label className="flex items-center gap-3">
          <Mail className="size-4 text-zinc-400" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="email" placeholder="E-mail for receipts and AutoPay" aria-label="E-mail" className="h-11 flex-1 rounded-xl bg-zinc-100 px-3 text-[15px] outline-none focus:ring-2 focus:ring-emerald-500 dark:bg-zinc-800" />
        </label>
        <p className="flex items-center gap-3 text-sm">
          <Phone className="size-4 text-zinc-400" />
          <span className="flex-1">{phoneText(p.driver.phone)}</span>
          <span className="text-[11px] text-zinc-500">Signed in with this number</span>
        </p>
        {changed ? (
          <Pill busy={busy} onClick={() => void save()}>
            Save
          </Pill>
        ) : null}
      </Card>

      <Card className="mt-3 divide-y divide-zinc-100 p-0 dark:divide-zinc-800">
        <Row icon={<Wallet className="size-4" />} href="/wallet" title="Wallet" sub={`${rupeeText(p.wallet.balance)}${p.mandate?.status === "active" ? " · pay as you go on" : ""}`} />
        <Row icon={<Gauge className="size-4" />} href="/limits" title="Limits" sub="Your own limits and what happens when they end" />
        <Row icon={<Users className="size-4" />} href="/family" title="Family and friends" sub="Who charges on your account" />
        <Row icon={<Clock3 className="size-4" />} href="/history" title="My charges" sub="Receipts and PDFs" />
      </Card>

      <Card className="mt-3 space-y-4">
        <div className="flex items-center gap-3">
          <Bell className="size-4 text-zinc-400" />
          <span className="flex-1">
            <span className="block text-sm font-medium">Notifications</span>
            <span className="block text-[11px] text-zinc-500">
              {push.state === "unsupported"
                ? installed
                  ? "This phone cannot show web notifications."
                  : "Add the app to your home screen first (iPhone)."
                : push.state === "blocked"
                  ? "Blocked: allow them in your phone's settings."
                  : "Charge finished, wallet running low."}
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={push.state === "on"}
            aria-label="Notifications"
            disabled={push.state === "busy" || push.state === "unsupported" || push.state === "blocked"}
            onClick={() => void (push.state === "on" ? push.turnOff() : push.turnOn().then((m) => m && setError(m)))}
            className={cn("relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40", push.state === "on" ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700")}
          >
            <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition", push.state === "on" ? "left-[22px]" : "left-0.5")} />
          </button>
        </div>
        <div className="flex items-center gap-3">
          <Smartphone className="size-4 text-zinc-400" />
          <span className="flex-1">
            <span className="block text-sm font-medium">App on your home screen</span>
            <span className="block text-[11px] text-zinc-500">{installed ? "Installed. It opens like an app." : "Android: browser menu, Install app. iPhone: Share, then Add to Home Screen."}</span>
          </span>
        </div>
      </Card>

      <Pill tone="light" className="mt-5 text-red-600" onClick={() => void signOut()}>
        <LogOut className="size-4" /> Sign out
      </Pill>
    </Screen>
  );
}

function Row({ icon, href, title, sub }: { icon: React.ReactNode; href: string; title: string; sub: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 p-4">
      <span className="flex size-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-zinc-500">{sub}</span>
      </span>
      <ChevronRight className="size-4 text-zinc-300" />
    </Link>
  );
}
