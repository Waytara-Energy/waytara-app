"use client";

import { Clock3, Settings, Wallet } from "lucide-react";
import { RoundLink } from "./kit";

// The round buttons at the top of the signed-in screens: past charges, the wallet, settings and profile (limits and family are there).
export function AppActions() {
  return (
    <>
      <RoundLink href="/history" label="My charges" className="size-10">
        <Clock3 className="size-[18px]" />
      </RoundLink>
      <RoundLink href="/wallet" label="Wallet" className="size-10">
        <Wallet className="size-[18px]" />
      </RoundLink>
      <RoundLink href="/profile" label="Settings and profile" className="size-10">
        <Settings className="size-[18px]" />
      </RoundLink>
    </>
  );
}
