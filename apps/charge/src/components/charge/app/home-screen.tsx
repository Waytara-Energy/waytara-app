"use client";

import { useRouter } from "next/navigation";
import { PlugZap, ScanLine } from "lucide-react";
import { kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import type { SiteBoard } from "@/lib/charge/board-types";
import type { ChargeHistory } from "@/lib/charge/driver";
import { phoneText } from "@/lib/charge/phone";
import { AppActions } from "./app-actions";
import { ChargerRow, usable } from "./charger-row";
import { Card, Heading, Screen, TopBar } from "./kit";
import { InstallHint } from "./install-hint";
import { SignInDock } from "./sign-in-dock";
import { chargeCost } from "./history-model";

// The app's home (charge.waytaraenergy.com, and what the home-screen app opens). Signed out: one screen with the sign-in. Signed in: this
// month at a glance and the chargers of the sites the driver uses, each opening straight to it.

export function SignedOutHome() {
  const router = useRouter();
  return (
    <Screen fit>
      <TopBar />
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="flex size-24 items-center justify-center rounded-full bg-white dark:bg-zinc-900">
          <PlugZap className="size-10 text-emerald-500" />
        </span>
        <h1 className="mt-6 text-[26px] font-semibold leading-tight tracking-tight">Charge your EV</h1>
        <p className="mt-2 max-w-[18rem] text-sm text-zinc-500 dark:text-zinc-400">Scan the QR on a WayTara charger, or sign in to see your chargers and charges.</p>
      </div>
      <SignInDock onDone={() => router.refresh()} title="Sign in" />
    </Screen>
  );
}

export function HomeScreen({ phone, boards, history }: { phone: string; boards: SiteBoard[]; history: ChargeHistory }) {
  const month = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
  const thisMonth = history.charges.filter((c) => new Date(c.started_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7) === month);
  const kwh = thisMonth.reduce((s, c) => s + (c.kwh ?? 0), 0);
  const spent = thisMonth.reduce((s, c) => s + (chargeCost(c, history.payments) ?? 0), 0);
  const charging = boards.flatMap((b) => b.chargers).find((c) => c.running?.mine);

  return (
    <Screen>
      <TopBar right={<AppActions />} />
      <Heading title="My chargers" sub={phoneText(phone)} />

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Tile label="Charges" value={String(thisMonth.length)} />
        <Tile label="kWh" value={kwhText(kwh).replace(" kWh", "")} />
        <Tile label="Spent" value={rupeeText(spent)} />
      </div>
      <p className="mt-1.5 px-1 text-[11px] text-zinc-500">This month</p>

      {charging ? (
        <a href={`/c/${charging.id}`} className="mt-4 block rounded-3xl bg-emerald-500 p-4 text-white">
          <p className="text-xs font-medium opacity-80">Charging now</p>
          <p className="mt-0.5 text-lg font-semibold">
            {charging.label} · {kwhText(charging.running!.kwh)}
          </p>
          <p className="text-sm opacity-90">Tap to see it live or stop</p>
        </a>
      ) : null}

      {boards.length === 0 ? (
        <Card className="mt-5 text-center">
          <ScanLine className="mx-auto size-8 text-zinc-400" />
          <p className="mt-2 font-semibold">No chargers yet</p>
          <p className="mt-1 text-sm text-zinc-500">Scan the QR on a charger to start. It shows up here next time.</p>
        </Card>
      ) : (
        boards.map((b) => (
          <section key={b.siteId} className="mt-5">
            <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-zinc-500">{b.siteName}</h2>
            <div className="mt-2 space-y-2">
              {[...b.chargers]
                .sort((x, y) => Number(usable(y)) - Number(usable(x)))
                .map((c) => (
                  <ChargerRow key={c.id} c={c} href={`/c/${c.id}`} />
                ))}
            </div>
          </section>
        ))
      )}
      <InstallHint />
    </Screen>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-3.5">
      <p className="truncate text-lg font-semibold tabular-nums">{value}</p>
      <p className="text-[11px] text-zinc-500">{label}</p>
    </Card>
  );
}
