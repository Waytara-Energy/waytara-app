import type { Charger } from "./chargers";
import type { Why } from "./ending";
import type { Extras, Limits, Used } from "./limits";
import type { Vehicle } from "./vehicles";

// What an account holds, as the screens show it: the same for the sample account (sample.ts) and the real one (live/store.ts).

export const STEPS = ["phone", "code", "you", "vehicle", "asklocation", "finding", "chargers", "ready", "tap", "tapnew", "amount", "allowance", "pay", "paying", "starting", "nostart", "asknotify", "charging", "done", "book", "booked", "booking", "missed", "nolocation", "nointernet", "empty", "private", "askamount", "askwait"] as const;
export type Step = (typeof STEPS)[number];

/** "bill": the site writes it on the monthly bill; "family": the wallet or the free kWh of the family owner; "upi": a UPI app we do not know by name. */
export type PayKey = "wallet" | "gpay" | "phonepe" | "paytm" | "bhim" | "upi" | "card" | "free" | "bill" | "family";
export const PAY_NAME: Record<PayKey, string> = { wallet: "Wallet", gpay: "Google Pay", phonepe: "PhonePe", paytm: "Paytm", bhim: "BHIM", card: "Card or net banking", free: "Free allowance", bill: "Monthly bill of the site", family: "Family account", upi: "UPI" };

export interface Charge {
  id: string;
  /** the receipt number, when the id is too long to read out */
  no?: string;
  c: Charger;
  car?: Vehicle;
  kwh: number;
  by: PayKey;
  /** paid before the charge, or set aside in the wallet; 0 for a free one */
  paid: number;
  cost: number;
  back: number;
  start: number;
  end: number;
  why?: Why;
  stars?: number;
  /** what the driver wrote with the stars */
  review?: string;
  /** from the server: the GST inside the cost (null: none), and who sold it. Without them: 18 %, sold by the site */
  gst?: { pct: number; amount: number } | null;
  seller?: string;
  /** test mode: nothing was collected */
  test?: boolean;
  /** the kWh asked for (null: until the car is full) */
  asked?: number | null;
  /** an offer: the price per kWh before it, and the amount it took off */
  list?: number;
  offerAmt?: number;
  /** battery % at the end, when the charger tells it (DC) */
  soc?: number;
  /** the charger lost its connection: billed by its last reading */
  lost?: boolean;
  /** the car and its number plate, the charger's code and the plug, as the server keeps them */
  carText?: string;
  plate?: string;
  code?: string;
  plug?: number;
  /** the seller is not registered for GST: no GST on the receipt */
  noGst?: boolean;
}
export interface Live {
  c: Charger;
  car?: Vehicle;
  by: PayKey;
  paid: number;
  /** null: until the car is full */
  target: number | null;
  kwh: number;
  /** what it ends for when nothing happens before */
  ends: Why;
  /** the power now, when the charger says it */
  kw?: number;
  /** the charger has no connection: it charges on, but the numbers stand still */
  lost?: boolean;
}
export interface Entry {
  id: string;
  kind: "add" | "charge" | "out" | "auto" | "refund";
  text: string;
  at: number;
  amount: number;
  /** for support: how it was paid (UPI, card), the payment company's order id, the bank's reference (UTR), and whether it went through */
  method?: string;
  order?: string;
  utr?: string;
  status?: "paid" | "pending" | "failed";
  /** the charge it belongs to (its receipt), and the site */
  session?: string;
  site?: string;
  test?: boolean;
}

/** Somebody who charges on this account, with limits of their own. */
export interface Member extends Limits, Extras {
  id: string;
  name: string;
  phone: string;
  used: Used;
}
export const MEMBERS_MAX = 3;

/** What was paid for, before the charger has started. */
export interface Job {
  by: PayKey;
  paid: number;
  /** null: until the car is full */
  kwh: number | null;
  /** the payment on the server */
  payment?: string;
}
/** What the driver needs to pay: a code to scan on a computer, or the link that opens the UPI app. */
export interface PayView {
  qr?: string;
  links?: { name: string; url: string }[];
}
/** How a payment ended; an empty error: the driver called it off. */
export type Paid = { job: Job } | { error: string };

/** What another page asks of the map page: show this charger (and charge there, or go on with a payment made on another page), a booking, or a step. */
export interface Ask {
  charger?: string;
  charge?: boolean;
  tap?: boolean;
  /** the payment that was made on the bank's page */
  order?: string;
  booking?: string;
  step?: Step;
  /** a private charger this number may not use: the card says so and offers to ask the owner */
  private?: string;
}

const D = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const H = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
export const dayText = (t: number) => D.format(t);
export const timeText = (t: number) => `${D.format(t)}, ${H.format(t)}`;
export const monthText = (t: number) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(t);
