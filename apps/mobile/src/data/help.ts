import { EARLY_MIN, HOLD_MIN } from "./booking";

export interface Question {
  q: string;
  a: string;
}

export const QUESTIONS: { title: string; list: Question[] }[] = [
  {
    title: "Charging",
    list: [
      { q: "Charging does not start", a: "Check that the plug is all the way in, at the car and at the charger. Lock the car, wait a few seconds and try again. Still nothing? Try another charger, or tell us. If a charge does not start within 10 minutes, the whole amount goes back to you." },
      { q: "The plug does not come out", a: "Stop the charge in the app first, then unlock the car. Most cars hold the plug until they are unlocked. Never pull with force." },
      { q: "Why did my charge stop?", a: "Your battery may be full, the amount you paid is used up, your own limit is reached, or the next person's booking starts. The receipt shows how many kWh you got." },
      { q: "Can I leave the app?", a: "Yes. Charging goes on, and we tell you when it is done." },
    ],
  },
  {
    title: "Money",
    list: [
      { q: "When do I get my money back?", a: "What you did not use goes back by itself, to where you paid from. Your bank usually shows it in 5 to 7 working days. Less than ₹1 cannot be sent back." },
      { q: "How does AutoPay work?", a: "Your wallet pays first. When it is empty you can go on charging up to your limit, and your bank pays the rest, usually the next day. ₹1 is taken to set it up and given back. You can switch it off in Wallet." },
      { q: "Where is my bill?", a: "Open Profile, then My charges, and press the charge. You can share the receipt from there." },
      { q: "Who sells me the charging?", a: "The owner of the site. Their name is on the receipt. WayTara runs the app, collects the payment for the owner and sends back what you did not use." },
    ],
  },
  {
    title: "Bookings and account",
    list: [
      { q: "What happens if I am late?", a: `The charger is kept for ${HOLD_MIN} minutes after your booked time. If you have not started charging by then, the booking is cancelled. It costs nothing, and you can book again.` },
      { q: "Can I start before my booked time?", a: `Yes, up to ${EARLY_MIN} minutes before, if the charger is free.` },
      { q: "Can my family charge on my account?", a: "Yes, up to 3 people. Add them in Profile, under Family and friends. They sign in with their own number and use your wallet, within the limits you set." },
    ],
  },
];

export const PROBLEMS = [
  { key: "start", title: "Charging did not start" },
  { key: "stop", title: "It stopped by itself" },
  { key: "broken", title: "The charger is damaged or off" },
  { key: "amount", title: "The amount is wrong" },
  { key: "refund", title: "My refund is missing" },
  { key: "other", title: "Something else" },
] as const;
export type Problem = (typeof PROBLEMS)[number]["key"];
export const PROBLEM_NAME = Object.fromEntries(PROBLEMS.map((p) => [p.key, p.title])) as Record<Problem, string>;

/** What was reported. The real app makes a support ticket of it. */
export interface Report {
  id: string;
  problem: Problem;
  text: string;
  /** the receipt number of the charge it is about */
  charge?: string;
  at: number;
}

/** "Something else" says nothing without words. */
export const reportOk = (problem: Problem | null, text: string) => !!problem && (problem !== "other" || text.trim().length >= 10);
