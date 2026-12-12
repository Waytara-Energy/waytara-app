"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { SiteBoard } from "@/lib/charge/board-types";
import { phoneText } from "@/lib/charge/phone";
import { call, rememberSite } from "./api";
import { AppActions } from "./app-actions";
import { ChargerRow, usable } from "./charger-row";
import { Heading, Screen, TopBar } from "./kit";
import { SignInDock } from "./sign-in-dock";
import { InstallHint } from "./install-hint";

// The screen a QR opens. Signed out it is one phone screen: the site's chargers (name, power, price, state and time left) with the sign-in
// dock at the bottom. Signed in it is the charger list with the app's buttons; tapping a charger opens it. The list refreshes every 10 s.

export function BoardScreen({ initial, focus }: { initial: SiteBoard; focus?: string }) {
  const router = useRouter();
  const [board, setBoard] = React.useState(initial);
  const signedIn = board.driver !== null;

  React.useEffect(() => rememberSite(initial.siteId), [initial.siteId]);

  React.useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await call<SiteBoard>(`/api/c/board?site=${initial.siteId}`);
      if (!stop && r.ok) setBoard(r.data);
    };
    const t = setInterval(() => void tick(), 10_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [initial.siteId]);

  const list = board.chargers;
  const free = list.filter((c) => c.availability === "free" || c.availability === "plugged").length;

  if (!signedIn)
    return (
      <Screen fit>
        <TopBar />
        <Heading
          title={board.siteName}
          sub={list.length === 1 ? (free ? "This charger is available." : "Here is the charger.") : `${free} of ${list.length} chargers available`}
        />
        <div className="-mx-1 mt-4 min-h-0 flex-1 space-y-2 overflow-y-auto px-1 pb-3">
          {list.map((c) => (
            <ChargerRow key={c.id} c={c} focused={c.id === focus} />
          ))}
        </div>
        <SignInDock onDone={() => router.refresh()} />
      </Screen>
    );

  const mineFirst = [...list].sort((a, b) => Number(usable(b)) - Number(usable(a)));
  return (
    <Screen>
      <TopBar right={<AppActions />} />
      <Heading title={board.siteName} sub={`Signed in as ${phoneText(board.driver!.phone)} · pick a charger`} />
      <div className="mt-4 space-y-2">
        {mineFirst.map((c) => (
          <ChargerRow key={c.id} c={c} href={`/c/${c.id}`} focused={c.id === focus} />
        ))}
      </div>
      {board.testMode ? <p className="mt-4 px-1 text-xs text-zinc-500">Test mode at this site: you choose how much to charge and nothing is collected.</p> : null}
      <InstallHint />
    </Screen>
  );
}
