// UPI AutoPay: charging goes on when the wallet is empty, up to a limit, and the bank pays the rest the next day.
// The rules are the server's: the limit is approved once in a UPI app, and never more than that is due at the same time.

import type { PayKey } from "./account";

/** "refused": the bank did not pay, so nothing more is charged on AutoPay until the wallet is filled up. */
export interface AutoPay {
  status: "off" | "on" | "refused";
  limit: number;
  app: PayKey;
  since: number;
}
export const AUTO_OFF: AutoPay = { status: "off", limit: 500, app: "gpay", since: 0 };
export const AUTO_LIMITS = [200, 500, 1000, 2000];

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What the bank still has to pay: the wallet is below zero by this much. */
export const owedOf = (balance: number) => round2(Math.max(0, -balance));
/** What can be charged for now: the wallet, and on AutoPay what is left up to the limit. */
export const spendable = (balance: number, held: number, auto: AutoPay) => round2(Math.max(0, balance - held + (auto.status === "on" ? auto.limit : 0)));
/** A refused AutoPay works again once nothing is owed. */
export const afterAdding = (auto: AutoPay, balance: number): AutoPay => (auto.status === "refused" && balance >= 0 ? { ...auto, status: "on" } : auto);

export const autoText = (auto: AutoPay) => (auto.status === "off" ? "Off" : auto.status === "refused" ? "Your bank did not pay" : `On, up to ₹${auto.limit.toLocaleString("en-IN")}`);
