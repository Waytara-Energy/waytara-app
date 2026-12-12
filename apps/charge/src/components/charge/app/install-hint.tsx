"use client";

import * as React from "react";
import { Share, SquarePlus, X } from "lucide-react";
import { Pill } from "./kit";

// After sign-in: "Add WayTara Charge to your home screen" — it then opens like an app (no browser bar, no QR needed) and can send live
// updates. Android/Chrome offers its install prompt; on an iPhone the steps are shown (Share, then Add to Home Screen; iOS sends web
// notifications only to a home-screen app). Hidden once installed, or for 14 days after it is closed.

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const KEY = "wt-charge-install-closed";
const QUIET_MS = 14 * 24 * 3600 * 1000;

export function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function InstallHint() {
  const [prompt, setPrompt] = React.useState<InstallPrompt | null>(null);
  const [ios, setIos] = React.useState(false);
  const [hidden, setHidden] = React.useState(true);

  React.useEffect(() => {
    const closedAt = Number(localStorage.getItem(KEY) ?? 0);
    const t = setTimeout(() => {
      setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
      setHidden(isStandalone() || Date.now() - closedAt < QUIET_MS);
    }, 0);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => {
      clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  if (hidden || (!prompt && !ios)) return null;
  const close = () => {
    localStorage.setItem(KEY, String(Date.now()));
    setHidden(true);
  };
  return (
    <section className="relative mt-5 rounded-3xl bg-zinc-900 p-5 text-white dark:bg-white dark:text-zinc-900">
      <button type="button" onClick={close} className="absolute right-3 top-3 rounded-full p-1.5 opacity-70 hover:opacity-100" aria-label="Not now">
        <X className="size-4" />
      </button>
      <SquarePlus className="size-7" />
      <p className="mt-3 text-[17px] font-semibold leading-snug">Get the WayTara Charge app</p>
      <p className="mt-1 pr-4 text-sm opacity-75">
        {prompt ? (
          "Open it in one tap from your home screen, with live updates while your car charges."
        ) : (
          <>
            Tap <Share className="inline size-4 align-text-bottom" /> Share, then <b>Add to Home Screen</b>. You get live updates while your car charges.
          </>
        )}
      </p>
      {prompt ? (
        <Pill
          tone="light"
          className="mt-4 h-12"
          onClick={async () => {
            await prompt.prompt();
            await prompt.userChoice;
            setPrompt(null);
            close();
          }}
        >
          Install the app
        </Pill>
      ) : null}
    </section>
  );
}
