import * as React from "react";
import { call } from "./api";
import { LIVE } from "./on";

// The server's sample data (apps/charge/src/lib/charge/sample-scenarios.ts), for WayTara's own test numbers.

export const SAMPLES = [
  { id: "visitor", title: "Visitor", text: "Signed out: the map, and signing in" },
  { id: "new", title: "New driver", text: "Signed in, with nothing yet" },
  { id: "upi", title: "Pays by UPI", text: "Before each charge; what is left comes back" },
  { id: "wallet", title: "Has a wallet", text: "With AutoPay, two family members and receipts" },
  { id: "family", title: "Family member", text: "Charges on the owner's wallet, within limits" },
  { id: "free", title: "Lives in an apartment", text: "Free kWh every day at the own site" },
  { id: "guest", title: "Guest of a site", text: "For a few days, on a monthly bill" },
];

/** Which sample is on, and whether this number may choose one (null: not known yet). */
export function useSample(signedIn = true) {
  const [s, setS] = React.useState<{ on: string | null; may: boolean | null }>({ on: null, may: null });
  React.useEffect(() => {
    if (!LIVE) return;
    let gone = false;
    // asked again when somebody signs in or out
    void call<{ scenario?: string | null; allowed?: boolean }>("sample").then((r) => {
      if (!gone) setS({ on: r.data.scenario ?? null, may: !!r.data.allowed });
    });
    return () => {
      gone = true;
    };
  }, [signedIn]);
  return s;
}
