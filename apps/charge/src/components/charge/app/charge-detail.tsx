"use client";

import { Download, Zap } from "lucide-react";
import { durationText, kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import type { ChargeHistory } from "@/lib/charge/driver";
import { TopBar } from "./kit";
import { Rows, paymentRows } from "./history-screen";
import { phoneText } from "@/lib/charge/phone";
import { chargeBill, dateTimeText, gstText, paymentOf, sellerText, SOURCE_TEXT, type HistCharge } from "./history-model";

// One charge in full: kWh, charger and site, when and how long, how it was paid for and what it cost, the payment record (references,
// refund and where it is), and the PDF of all of it.

const STOP: Record<string, string> = {
  Local: "Stopped at the charger",
  Remote: "Stopped from the app",
  EVDisconnected: "Car unplugged",
  EnergyLimitReached: "Reached the kWh",
  limit: "Reached the limit",
};

/** The bottom edge of a printed slip: a zig-zag, made by a mask on the paper. */
const ZIGZAG = {
  WebkitMaskImage: "linear-gradient(#000 0 0) top / 100% calc(100% - 12px) no-repeat, conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 16px 12px repeat-x",
  maskImage: "linear-gradient(#000 0 0) top / 100% calc(100% - 12px) no-repeat, conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 16px 12px repeat-x",
} as const;

export function ChargeDetail({ c, h, qr }: { c: HistCharge; h: ChargeHistory; qr?: string }) {
  const p = paymentOf(c, h.payments);
  const bill = chargeBill(c, h.payments);
  const rows: [string, string | null][] = [
    ["Charger", c.charger ?? "Charger"],
    ["Site", c.site],
    ["Started", dateTimeText(c.started_at)],
    ["Ended", c.ended_at ? dateTimeText(c.ended_at) : "Charging now"],
    ["Time", c.ended_at ? durationText(Date.parse(c.ended_at) - Date.parse(c.started_at)) : null],
    ["How", SOURCE_TEXT[c.source] ?? c.source],
    ["Price", c.wallet_price != null ? `${rupeeText(c.wallet_price)}/kWh` : null],
    ["GST in it", gstText(c, rupeeText)],
    ["Cashback", c.cashback_amount ? `${rupeeText(c.cashback_amount)}${c.source === "wallet" ? " to the wallet" : ""}` : null],
    ["Sold by", sellerText(c)],
    ["Account", c.on_account_of ? phoneText(c.on_account_of) : null],
    ["Why it stopped", c.stop_reason ? (STOP[c.stop_reason] ?? c.stop_reason) : null],
    ["Phone", phoneText(h.phone)],
  ];
  const paidText =
    bill.kind === "paid" && bill.amount !== null
      ? `${rupeeText(bill.amount)} paid`
      : bill.kind === "statement"
        ? `${rupeeText(bill.amount!)} on the site's statement`
        : bill.kind === "test"
          ? "Test charge · nothing collected"
          : bill.kind === "wallet"
            ? `${bill.amount !== null ? `${rupeeText(bill.amount)} ` : ""}from ${c.on_account_of ? `${phoneText(c.on_account_of)}'s` : "your"} wallet`
            : bill.kind === "family"
              ? `On ${c.on_account_of ? phoneText(c.on_account_of) : "your family"}'s account`
              : "Free";
  return (
    <div className="min-h-dvh bg-gradient-to-b from-emerald-600 to-emerald-800 text-zinc-900">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
        <TopBar back="/history" />
        <article className="mt-4 bg-white px-5 pb-8 pt-6 shadow-xl" style={ZIGZAG} aria-label="Receipt">
          <div className="flex items-center justify-between">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo.png" alt="WayTara" className="h-5 w-auto" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Charge receipt</span>
          </div>
          <div className="mt-6 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Zap className="size-5" />
            </span>
            <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums">{kwhText(c.kwh)}</p>
            <p className="mt-1 text-sm font-medium text-emerald-700">{paidText}</p>
          </div>
          <div className="my-5 border-t border-dashed border-zinc-300" />
          <Rows rows={rows} />
          {p ? (
            <>
              <div className="my-5 border-t border-dashed border-zinc-300" />
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">Payment</p>
              <Rows rows={paymentRows(p)} />
            </>
          ) : null}
          <div className="my-5 border-t border-dashed border-zinc-300" />
          <div className="flex items-center gap-4">
            {qr ? <div className="size-20 shrink-0 [&_svg]:h-full [&_svg]:w-full" aria-label="QR code that opens this receipt" dangerouslySetInnerHTML={{ __html: qr }} /> : null}
            <p className="text-[11px] leading-relaxed text-zinc-500">
              Receipt {c.id.slice(0, 8).toUpperCase()}
              <br />
              WayTara Energy · charge.waytaraenergy.com
              <br />
              Scan to open this receipt again.
            </p>
          </div>
        </article>
        <a href={`/api/c/history/${c.id}/pdf`} className="mt-6 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-white text-[15px] font-medium text-emerald-800">
          <Download className="size-4" /> Download PDF
        </a>
      </div>
    </div>
  );
}
