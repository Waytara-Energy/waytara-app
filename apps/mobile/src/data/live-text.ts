import { billOf, kwhText, rupees } from "./money";

// What the live charging card on the lock screen says (Android's ongoing notification, later the iPhone's Live Activity). The app fills it
// from the charge on its screen; while the app is closed the server's push brings the same numbers. No screen code, so it can be tested.

export interface LiveInfo {
  site: string;
  kwh: number;
  /** ₹ per kWh: before tax when `gst` is given (the server's push), otherwise GST included (the app) */
  price: number;
  /** the GST to add to `price`, in % (the server's push); null or left out: none to add */
  gst?: number | null;
  /** paid before the start or held in the wallet; 0: billed or free */
  paid: number;
  free: boolean;
  /** kWh it stops at; null: until the car is full */
  target: number | null;
  kw?: number | null;
  /** the charger has lost its connection: the numbers stand still */
  lost?: boolean;
  /** asked to start, not charging yet */
  starting?: boolean;
}

export interface LiveText {
  title: string;
  text: string;
  /** the few characters in the status bar chip */
  chip: string;
  /** 0-100 toward the target; -1 when there is none */
  progress: number;
}

export function liveText(x: LiveInfo): LiveText {
  const kwh = Math.max(0, x.kwh);
  const price = x.price * (1 + (x.gst ?? 0) / 100);
  const cost = x.free ? 0 : x.paid > 0 ? billOf(x.paid, kwh, price).cost : Math.round(kwh * price * 100) / 100;
  const target = x.target && x.target > 0 ? x.target : null;
  if (x.starting) return { title: "Starting your charge", text: x.site, chip: "Starting", progress: -1 };
  const money = x.free ? "Free" : rupees(cost);
  const parts = x.lost ? [money, "Charger offline, the numbers catch up"] : [money, x.kw ? `${x.kw.toFixed(1)} kW` : null, x.site];
  return {
    title: target ? `Charging · ${kwh.toFixed(1)} of ${kwhText(target)}` : `Charging · ${kwhText(kwh)}`,
    text: parts.filter(Boolean).join(" · "),
    chip: kwhText(kwh),
    progress: target ? Math.round(Math.min(1, kwh / target) * 100) : -1,
  };
}
