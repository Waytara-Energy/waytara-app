"use client";

// Cashfree's checkout script, loaded on first use (paying for a charge, buying kWh for a balance).

declare global {
  interface Window {
    Cashfree?: (o: { mode: "sandbox" | "production" }) => { checkout: (o: { paymentSessionId: string; redirectTarget?: string }) => Promise<unknown> };
  }
}

export function loadCashfree(): Promise<NonNullable<Window["Cashfree"]>> {
  if (window.Cashfree) return Promise.resolve(window.Cashfree);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    s.async = true;
    s.onload = () => (window.Cashfree ? resolve(window.Cashfree) : reject(new Error("no Cashfree")));
    s.onerror = () => reject(new Error("Cashfree did not load"));
    document.head.appendChild(s);
  });
}
