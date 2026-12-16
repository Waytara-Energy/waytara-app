import { EARLY_MIN, HOLD_MIN } from "./booking";

// What the app tells a driver when it is closed. The server sends the same words, so they are written once, here.

export const NOTICES = [
  { key: "charge", title: "Charging", sub: "Finished, stopped early, or a problem" },
  { key: "booking", title: "Bookings", sub: `${EARLY_MIN} minutes before, and when your ${HOLD_MIN} minutes start` },
  { key: "free", title: "A charger is free", sub: "Only for chargers where you pressed Notify me" },
  { key: "money", title: "Money", sub: "Refunds, AutoPay and the wallet" },
  { key: "report", title: "Answers to your reports", sub: "When WayTara writes to you" },
] as const;
export type Notice = (typeof NOTICES)[number]["key"];
export const ALL_ON = Object.fromEntries(NOTICES.map((n) => [n.key, true])) as Record<Notice, boolean>;

/** A title of at most about 30 letters and one short sentence: more is cut off on the lock screen. */
export const WORDING = {
  done: (site: string, kwh: string, cost: string) => ({ kind: "charge", title: "Charging finished", body: `${kwh} at ${site}, ${cost}. Please move your car for the next driver.` }),
  early: (site: string, why: string) => ({ kind: "charge", title: "Charging stopped early", body: `${site}: ${why}. You pay only for what you got.` }),
  nostart: (site: string) => ({ kind: "charge", title: "Charging did not start", body: `Open the app to try again at ${site}, or get your money back.` }),
  soon: (site: string, time: string) => ({ kind: "booking", title: `Your charger at ${time}`, body: `${site} is kept for you. Start within ${HOLD_MIN} minutes of your time.` }),
  hold: (site: string) => ({ kind: "booking", title: `${HOLD_MIN} minutes to start charging`, body: `${site} is kept for you. After that the booking is cancelled.` }),
  missed: (site: string) => ({ kind: "booking", title: "Booking cancelled", body: `You had not started charging at ${site} in time. You can book again.` }),
  free: (site: string) => ({ kind: "free", title: "The charger is free", body: `${site} can be used now.` }),
  refund: (amount: string) => ({ kind: "money", title: `${amount} is on its way back`, body: "Your bank usually shows it in 5 to 7 working days." }),
  refused: (amount: string) => ({ kind: "money", title: "Your bank did not pay", body: `Add ${amount} to your wallet to use AutoPay again.` }),
  answer: (id: string) => ({ kind: "report", title: "WayTara answered you", body: `Report ${id}: open the app to read it.` }),
} satisfies Record<string, (...a: string[]) => { kind: Notice; title: string; body: string }>;
