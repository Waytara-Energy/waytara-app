import type { PayKey, PayView } from "../account";
import { wait } from "../wait";
import { call, errorOf } from "./api";

// Paying with Cashfree: on a phone the UPI app opens by itself, on a computer a code is shown to scan, and a card is paid on Cashfree's own page,
// which leads back here with ?order=. Until Cashfree has switched UPI links on for WayTara, its own page is used for UPI as well.

type Apps = Record<"gpay" | "phonepe" | "paytm" | "bhim" | "any", string | null>;
type Mode = "sandbox" | "production";
type Checkout = (o: { mode: Mode }) => { checkout: (o: { paymentSessionId: string; redirectTarget: string }) => Promise<unknown> };

export const onPhone = () => /Android|iPhone|iPad/i.test(navigator.userAgent);
const NAMES: [keyof Apps, string][] = [
  ["gpay", "Google Pay"],
  ["phonepe", "PhonePe"],
  ["paytm", "Paytm"],
  ["bhim", "BHIM"],
  ["any", "Another UPI app"],
];

/** Opens the chosen app, and gives the links of all of them in case it is not on this phone. */
export function openApp(apps: Apps, by: PayKey): PayView {
  const link = apps[by as keyof Apps] ?? apps.any;
  if (link) window.location.href = link;
  return { links: NAMES.flatMap(([k, name]) => (apps[k] ? [{ name, url: apps[k] }] : [])) };
}

function loadCashfree(): Promise<Checkout> {
  const has = () => (window as { Cashfree?: Checkout }).Cashfree;
  const there = has();
  if (there) return Promise.resolve(there);
  return new Promise((done, fail) => {
    const s = document.createElement("script");
    s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    s.async = true;
    s.onload = () => {
      const c = has();
      if (c) done(c);
      else fail(new Error("no Cashfree"));
    };
    s.onerror = () => fail(new Error("Cashfree did not load"));
    document.head.appendChild(s);
  });
}

/** Opens the payment of an order; what is shown meanwhile, or what went wrong. */
export async function openPayment(session: string, mode: Mode, by: PayKey): Promise<PayView | { error: string }> {
  if (by !== "card") {
    const phone = onPhone();
    const r = await call<{ apps?: Apps; qr?: string }>("pay/upi", { payment_session_id: session, qr: !phone });
    if (r.ok && r.data.apps) return openApp(r.data.apps, by);
    if (r.ok && r.data.qr) return { qr: r.data.qr };
  }
  try {
    const cashfree = await loadCashfree();
    await cashfree({ mode }).checkout({ paymentSessionId: session, redirectTarget: "_self" });
    return {};
  } catch {
    return { error: "The payment page could not be opened. Try again." };
  }
}

/** Waits until the money is in: null. Otherwise what went wrong; nothing ("") when the driver called it off. */
export async function settled(order: string, off?: AbortSignal): Promise<string | null> {
  for (let i = 0; i < 60; i++) {
    const r = await call<{ status: string }>(`pay/status?order=${encodeURIComponent(order)}`);
    if (off?.aborted) return "";
    if (r.ok && r.data.status === "paid") return null;
    if (r.ok && (r.data.status === "failed" || r.data.status === "expired")) return "The payment did not go through. Nothing was taken. Try again or choose another way.";
    if (r.status === 404 || r.status === 400) return errorOf(r);
    if (!(await wait(3000, off))) return "";
  }
  return "The payment has not come in yet. If money was taken, it goes back to you by itself.";
}

/** Waits until AutoPay is approved in the UPI app. */
export async function approved(id: string, off?: AbortSignal): Promise<string | null> {
  for (let i = 0; i < 60; i++) {
    const r = await call<{ status: string }>(`mandate?id=${encodeURIComponent(id)}`);
    if (off?.aborted) return "";
    if (r.ok && r.data.status === "active") return null;
    if (r.ok && (r.data.status === "failed" || r.data.status === "cancelled")) return "AutoPay was not approved, so it is still off. Try again or choose another app.";
    if (!(await wait(3000, off))) return "";
  }
  return "Your approval has not come in yet. Open this page again in a while.";
}
export type { Apps, Mode };
