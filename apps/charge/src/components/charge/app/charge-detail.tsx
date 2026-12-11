"use client";

import { Download, Zap } from "lucide-react";
import { durationText, kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import type { ChargeHistory } from "@/lib/charge/driver";
import { Card, Screen, TopBar } from "./kit";
import { Rows, paymentRows } from "./history-screen";
import { phoneText } from "@/lib/charge/phone";
import { chargeBill, dateTimeText, paymentOf, SOURCE_TEXT, type HistCharge } from "./history-model";

// One charge in full: kWh, charger and site, when and how long, how it was paid for and what it cost, the payment record (references,
// refund and where it is), and the PDF of all of it.

const STOP: Record<string, string> = {
  Local: "Stopped at the charger",
  Remote: "Stopped from the app",
  EVDisconnected: "Car unplugged",
  EnergyLimitReached: "Reached the kWh",
  limit: "Reached the limit",
};

export function ChargeDetail({ c, h }: { c: HistCharge; h: ChargeHistory }) {
  const p = paymentOf(c, h.payments);
  const bill = chargeBill(c, h.payments);
  const rows: [string, string | null][] = [
    ["Charger", c.charger ?? "Charger"],
    ["Site", c.site],
    ["Started", dateTimeText(c.started_at)],
    ["Ended", c.ended_at ? dateTimeText(c.ended_at) : "Charging now"],
    ["Time", c.ended_at ? durationText(Date.parse(c.ended_at) - Date.parse(c.started_at)) : null],
    ["How", SOURCE_TEXT[c.source] ?? c.source],
    ["Account", c.on_account_of ? phoneText(c.on_account_of) : null],
    ["Why it stopped", c.stop_reason ? (STOP[c.stop_reason] ?? c.stop_reason) : null],
    ["Phone", h.phone],
  ];
  return (
    <Screen>
      <TopBar back="/history" />
      <Card className="mt-4 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
          <Zap className="size-6" />
        </span>
        <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums">{kwhText(c.kwh)}</p>
        <p className="mt-1 text-sm text-zinc-500">
          {bill.kind === "paid" && bill.amount !== null
            ? `${rupeeText(bill.amount)} paid`
            : bill.kind === "statement"
              ? `${rupeeText(bill.amount!)} on the site's statement`
              : bill.kind === "test"
                ? "Test charge · nothing collected"
                : bill.kind === "balance"
                  ? c.on_account_of
                    ? `From ${phoneText(c.on_account_of)}'s balance`
                    : "From your balance"
                  : bill.kind === "family"
                    ? `On ${c.on_account_of ? phoneText(c.on_account_of) : "your family"}'s account`
                    : "Free"}
        </p>
      </Card>
      <Card className="mt-2">
        <Rows rows={rows} />
      </Card>
      {p ? (
        <Card className="mt-2">
          <p className="mb-3 text-sm font-semibold">Payment</p>
          <Rows rows={paymentRows(p)} />
        </Card>
      ) : null}
      <a
        href={`/api/c/history/${c.id}/pdf`}
        className="mt-5 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-zinc-900 text-[15px] font-medium text-white dark:bg-white dark:text-zinc-900"
      >
        <Download className="size-4" /> Download PDF
      </a>
    </Screen>
  );
}
