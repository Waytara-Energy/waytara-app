"use client";

import * as React from "react";
import { Share, SquarePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";

// "Add to home screen": the next charge is one tap away. Android/Chrome offers its install prompt; on an iPhone the steps are shown
// (Share, then Add to Home Screen). Hidden once installed or closed on this phone.

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const KEY = "wt-charge-a2hs";

export function AddToHome() {
  const [prompt, setPrompt] = React.useState<InstallPrompt | null>(null);
  const [ios, setIos] = React.useState(false);
  const [hidden, setHidden] = React.useState(true);

  React.useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const closed = localStorage.getItem(KEY) === "closed";
    const t = setTimeout(() => {
      setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
      setHidden(standalone || closed);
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
    localStorage.setItem(KEY, "closed");
    setHidden(true);
  };
  return (
    <section className="relative mt-6 rounded-2xl border border-dashed border-theme-border p-4">
      <button type="button" onClick={close} className="absolute right-2 top-2 rounded-full p-1.5 text-theme-muted hover:bg-theme-surface" aria-label="Close">
        <X className="size-4" />
      </button>
      <div className="flex items-center gap-3 pr-6">
        <SquarePlus className="size-6 shrink-0 text-emerald-600" />
        <div>
          <p className="font-medium text-theme-primary">Add WayTara Charge to your home screen</p>
          <p className="text-sm text-theme-secondary">
            {prompt ? (
              "Next time, open it in one tap: no QR, no sign-in."
            ) : (
              <>
                Tap <Share className="inline size-4 align-text-bottom" /> Share, then <b>Add to Home Screen</b>.
              </>
            )}
          </p>
        </div>
      </div>
      {prompt ? (
        <Button
          className="mt-3 w-full"
          variant="outline"
          onClick={async () => {
            await prompt.prompt();
            await prompt.userChoice;
            setPrompt(null);
            close();
          }}
        >
          Add to home screen
        </Button>
      ) : null}
    </section>
  );
}
