"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, Loader2, PlugZap, Receipt, ScanLine } from "lucide-react";
import { cn } from "@/lib/utils";
import { durationText, kwhText } from "@/lib/ev";
import { rupeeText } from "@waytara/charge/money";
import type { ChargeHistory } from "@/lib/charge/driver";
import { PhoneSignIn } from "./phone-sign-in";
import { AddToHome } from "./add-to-home";
import { Frame, Note, call, useSignOut } from "./shared";

// The driver's home (charge.waytaraenergy.com): their chargers to go back to, every charge with its kWh and cost, and every payment with its
// full record (amount paid, used, refunded, when, the payment and refund references, the method).

type Loaded = { state: "loading" } | { state: "signed_out" } | { state: "error"; message: string } | { state: "ok"; h: ChargeHistory };

const dt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "–";

const SOURCE: Record<string, string> = { access: "Registered", free: "Free", paid: "Paid" };
const REFUND: Record<string, string> = { SUCCESS: "Refunded", PENDING: "Refund on the way", ONHOLD: "Refund on hold", CANCELLED: "Refund cancelled", FAILED: "Refund failed" };

export function DriverHome() {
  const [loaded, setLoaded] = React.useState<Loaded>({ state: "loading" });
  const load = React.useCallback(async () => {
    const r = await call<ChargeHistory>("/api/c/history");
    if (r.status === 401) return setLoaded({ state: "signed_out" });
    if (!r.ok) return setLoaded({ state: "error", message: r.data.error ?? "Could not load your charges." });
    setLoaded({ state: "ok", h: r.data });
  }, []);
  React.useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);
  const signOut = useSignOut(React.useCallback(() => setLoaded({ state: "signed_out" }), []));

  if (loaded.state === "signed_out")
    return (
      <Frame title="EV charging" eyebrow="WayTara Charge">
        <PhoneSignIn onDone={load} intro="See your charges and payments. To charge, scan the QR on the charger." />
      </Frame>
    );
  if (loaded.state !== "ok")
    return (
      <Frame title="My charges">
        {loaded.state === "loading" ? (
          <div className="flex justify-center py-20 text-theme-muted">
            <Loader2 className="size-6 animate-spin" aria-label="Loading" />
          </div>
        ) : (
          <Note title="Could not load" body={loaded.message} tone="warn" />
        )}
      </Frame>
    );

  const h = loaded.h;
  const chargers = [...new Map(h.charges.map((c) => [c.equipment_id, c])).values()].slice(0, 4);
  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = h.charges.filter((c) => c.started_at.slice(0, 7) === month);
  return (
    <Frame title="My charges" eyebrow={h.phone} signedIn onSignOut={signOut}>
      <div className="mt-5 grid grid-cols-3 gap-2">
        <Tile label="Charges this month" value={String(thisMonth.length)} />
        <Tile label="kWh this month" value={kwhText(thisMonth.reduce((s, c) => s + (c.kwh ?? 0), 0)).replace(" kWh", "")} />
        <Tile label="Paid this month" value={rupeeText(h.payments.filter((p) => !p.is_test && p.created_at.slice(0, 7) === month).reduce((s, p) => s + (p.amount_used ?? (p.status === "paid" ? p.amount : 0)), 0))} />
      </div>

      {chargers.length ? (
        <section className="mt-6">
          <h2 className="text-sm font-medium text-theme-muted">Charge again</h2>
          <div className="mt-2 grid gap-2">
            {chargers.map((c) => (
              <Link key={c.equipment_id} href={`/c/${c.equipment_id}`} className="flex items-center gap-3 rounded-2xl border border-theme-border bg-theme-surface p-3 hover:border-emerald-400">
                <span className="flex size-9 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
                  <PlugZap className="size-4.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-theme-primary">{c.charger ?? "Charger"}</span>
                  <span className="block truncate text-xs text-theme-muted">{c.site}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : (
        <Note title="No charges yet" body="Scan the QR on a charger to start.">
          <ScanLine className="mt-3 size-8 text-theme-muted" />
        </Note>
      )}

      {h.payments.length ? (
        <section className="mt-6">
          <h2 className="text-sm font-medium text-theme-muted">Payments and refunds</h2>
          <div className="mt-2 grid gap-2">
            {h.payments.map((p) => (
              <PaymentRow key={p.id} p={p} />
            ))}
          </div>
        </section>
      ) : null}

      {h.charges.length ? (
        <section className="mt-6">
          <h2 className="text-sm font-medium text-theme-muted">Charges</h2>
          <ul className="mt-2 divide-y divide-theme-border rounded-2xl border border-theme-border bg-theme-surface">
            {h.charges.slice(0, 50).map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-theme-primary">{c.charger ?? "Charger"} · {c.site}</p>
                  <p className="text-xs text-theme-muted">
                    {dt(c.started_at)}
                    {c.ended_at ? ` · ${durationText(Date.parse(c.ended_at) - Date.parse(c.started_at))}` : " · charging now"} · {SOURCE[c.source] ?? c.source}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums text-theme-primary">{kwhText(c.kwh)}</p>
                  {c.amount_used !== null ? (
                    <p className="text-xs text-theme-muted">{rupeeText(c.amount_used)}</p>
                  ) : c.statement_price !== null && c.kwh !== null ? (
                    <p className="text-xs text-theme-muted">≈ {rupeeText(Math.round(c.kwh * c.statement_price * 100) / 100)} on statement</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <AddToHome />
    </Frame>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-theme-border bg-theme-surface p-3">
      <p className="text-lg font-semibold tabular-nums text-theme-primary">{value}</p>
      <p className="text-[11px] leading-tight text-theme-muted">{label}</p>
    </div>
  );
}

function PaymentRow({ p }: { p: ChargeHistory["payments"][number] }) {
  const [open, setOpen] = React.useState(false);
  const state = p.is_test
    ? p.kwh_delivered === null
      ? "Test charge · ready"
      : "Test charge · nothing collected"
    : p.status === "failed" || p.status === "expired"
      ? "Not paid"
      : p.status === "paid"
        ? p.kwh_delivered === null
          ? "Paid · ready to charge"
          : "Paid · settling"
        : p.refund_amount && p.refund_amount > 0
          ? (REFUND[p.refund_status ?? ""] ?? "Refund on the way")
          : "Done";
  const method = p.payment_method
    ? [p.payment_method.toUpperCase(), ...Object.values(p.method_detail ?? {}).filter((x) => typeof x === "string").slice(0, 2)].join(" · ")
    : null;
  const rows: [string, string | null][] = [
    ["Order", p.order_id],
    ["Paid", p.paid_at ? `${rupeeText(p.amount)} on ${dt(p.paid_at)}` : null],
    ["Method", method],
    ["Payment ref.", p.cf_payment_id],
    ["Bank ref.", p.bank_reference],
    ["Bought", `${kwhText(p.kwh_bought)} at ${rupeeText(p.price_per_kwh)}/kWh`],
    ["Charged", p.kwh_delivered !== null ? `${kwhText(p.kwh_delivered)} = ${rupeeText(p.amount_used)}` : null],
    ["Refund", p.refund_amount !== null ? `${rupeeText(p.refund_amount)}${p.refund_at ? ` on ${dt(p.refund_at)}` : ""}` : null],
    ["Refund state", p.refund_status ? (REFUND[p.refund_status] ?? p.refund_status) : null],
    ["Refund ref.", p.refund_arn ?? p.refund_id],
    ["Refund reached bank", p.refund_done_at ? dt(p.refund_done_at) : null],
  ];
  return (
    <div className="rounded-2xl border border-theme-border bg-theme-surface">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 p-3 text-left" aria-expanded={open}>
        <span className="flex size-9 items-center justify-center rounded-full bg-sky-500/10 text-sky-600">
          <Receipt className="size-4.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-theme-primary">
            {rupeeText(p.amount)} · {p.site}
          </span>
          <span className="block truncate text-xs text-theme-muted">
            {dt(p.created_at)} · {state}
          </span>
        </span>
        <ChevronDown className={cn("size-4 text-theme-muted transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-theme-border px-4 py-3 text-sm">
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <React.Fragment key={k}>
                <dt className="text-theme-muted">{k}</dt>
                <dd className="break-all text-right text-theme-primary">{v}</dd>
              </React.Fragment>
            ))}
        </dl>
      ) : null}
    </div>
  );
}
