"use client";

import { Clock3, Gauge, UserPlus } from "lucide-react";
import { RoundLink } from "./kit";

// The three round buttons at the top of the signed-in screens: past charges (with payments and PDFs), limits (and buying more), family.
export function AppActions() {
  return (
    <>
      <RoundLink href="/history" label="My charges" className="size-10">
        <Clock3 className="size-[18px]" />
      </RoundLink>
      <RoundLink href="/limits" label="Limits and balance" className="size-10">
        <Gauge className="size-[18px]" />
      </RoundLink>
      <RoundLink href="/family" label="Family and friends" className="size-10">
        <UserPlus className="size-[18px]" />
      </RoundLink>
    </>
  );
}
