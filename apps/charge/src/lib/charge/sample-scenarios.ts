// Sample data for trying the app (the flask button next to the wallet; staff test numbers only). Shared by the server and the screens.
// Everything is made up and lives only in the browser's cookie: nothing is read from or written to the database while it is on.
// To remove the feature later: delete this file, lib/charge/sample.ts, app/api/c/sample, components/charge/app/sample-control.tsx and the
// lines marked "sample data" in driver.ts, board.ts, the start / stop / sign-in / sign-out routes, the home page and the layout.

export const SAMPLE_COOKIE = "wt_sample";

export const SCENARIOS = [
  { id: "visitor", label: "Visitor", detail: "Signed out: the map and chargers, the sign-in rises when needed." },
  { id: "new", label: "New driver, no data", detail: "Signed in, nothing yet: empty wallet, no charges, no family." },
  { id: "free", label: "Free allowance", detail: "Number registered at an apartment: free kWh every day, with limits." },
  { id: "guest", label: "Guest pass", detail: "A site's guest pass for a few days, charged on a monthly statement." },
  { id: "family", label: "Family member (wife)", detail: "Charges on the owner's account and wallet, within her limits and hours." },
  { id: "wallet", label: "Driver with wallet", detail: "₹ wallet, UPI AutoPay, two family members, receipts and refunds." },
  { id: "upi", label: "Driver without wallet", detail: "Pays by UPI before each charge; unused money comes back." },
] as const;

export type Scenario = (typeof SCENARIOS)[number]["id"];

export const isScenario = (v: unknown): v is Scenario => typeof v === "string" && SCENARIOS.some((s) => s.id === v);

export const scenarioLabel = (s: Scenario) => SCENARIOS.find((x) => x.id === s)?.label ?? s;
