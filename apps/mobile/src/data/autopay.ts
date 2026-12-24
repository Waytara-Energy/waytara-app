// UPI AutoPay for the wallet: when the wallet drops below an amount the driver picks, the bank adds a fixed amount to it.
// Charging is paid from the wallet only. UPI AutoPay tells the payer a day before it takes the money, so a top-up is not instant.
// The rules are the server's (set_autopay): the top-up is approved once in a UPI app; more than that needs a new approval.

import type { PayKey } from "./account";

/** "pending": waiting for the approval in a UPI app. "refused": the bank did not pay the last top-up. */
export interface AutoPay {
  status: "off" | "pending" | "on" | "refused";
  /** top up when the wallet is below this */
  below: number;
  /** how much each top-up adds */
  topup: number;
  app: PayKey;
  since: number;
}
export const AUTO_OFF: AutoPay = { status: "off", below: 200, topup: 500, app: "gpay", since: 0 };
export const AUTO_BELOW = [100, 200, 500];
export const AUTO_TOPUPS = [300, 500, 1000, 2000];

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What the bank still has to pay: the wallet is below zero by this much (only from charges before wallet-only charging). */
export const owedOf = (balance: number) => round2(Math.max(0, -balance));
/** What can be charged for now: the wallet, less what is set aside for a charge. AutoPay adds money; it lends none. */
export const spendable = (balance: number, held: number) => round2(Math.max(0, balance - held));
/** A refused AutoPay works again once money is added by hand. */
export const afterAdding = (auto: AutoPay, balance: number): AutoPay => (auto.status === "refused" && balance >= 0 ? { ...auto, status: "on" } : auto);
/** Would AutoPay top up now? */
export const topsUp = (auto: AutoPay, balance: number, held: number) => auto.status === "on" && spendable(balance, held) < auto.below;

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const autoText = (auto: AutoPay) =>
  auto.status === "off" ? "Off" : auto.status === "pending" ? "Waiting for your approval" : auto.status === "refused" ? "Your bank did not pay" : `Adds ${inr(auto.topup)} below ${inr(auto.below)}`;
