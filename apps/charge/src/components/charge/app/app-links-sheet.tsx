"use client";

import { X } from "lucide-react";
import type { UpiApps } from "./upi-sheet";

// UPI apps to approve something in (the AutoPay mandate): the same icons as paying, opening the app straight away; or a page to open.
const APPS: { key: keyof UpiApps; name: string; mark: string; color: string }[] = [
  { key: "gpay", name: "Google Pay", mark: "G", color: "bg-white text-[#4285F4] ring-1 ring-zinc-200" },
  { key: "phonepe", name: "PhonePe", mark: "Pe", color: "bg-[#5f259f] text-white" },
  { key: "paytm", name: "Paytm", mark: "P", color: "bg-[#00baf2] text-white" },
  { key: "bhim", name: "BHIM", mark: "B", color: "bg-[#f47920] text-white" },
  { key: "any", name: "Other UPI", mark: "UPI", color: "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" },
];

export function AppLinksSheet({ title, text, apps, url, onClose }: { title: string; text: string; apps: UpiApps | null; url: string | null; onClose: () => void }) {
  const list = APPS.filter((a) => apps?.[a.key]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-[28px] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] dark:bg-zinc-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="text-lg font-semibold">{title}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex size-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800">
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-1 text-sm text-zinc-500">{text}</p>
        {list.length > 0 ? (
          <div className="mt-4 grid grid-cols-5 gap-2">
            {list.map((a) => (
              <a key={a.key} href={apps![a.key]!} className="flex flex-col items-center gap-1.5 rounded-2xl p-1 text-center transition active:scale-95">
                <span className={`flex size-12 items-center justify-center rounded-2xl text-sm font-bold ${a.color}`}>{a.mark}</span>
                <span className="text-[11px] leading-tight text-zinc-600 dark:text-zinc-300">{a.name}</span>
              </a>
            ))}
          </div>
        ) : null}
        {url ? (
          <a href={url} className="mt-4 block w-full rounded-full bg-zinc-900 py-3.5 text-center text-[15px] font-medium text-white dark:bg-white dark:text-zinc-900">
            Open the approval page
          </a>
        ) : null}
      </div>
    </div>
  );
}
