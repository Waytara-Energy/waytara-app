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
      { q: "Can I start with a tap?", a: "Yes. Turn on Tap to charge in your profile and choose how much, and whether your phone asks first. Then plug in and hold the top of your phone to the WayTara sign on the charger. It is paid from your wallet." },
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
/** The first message of a chat about each topic, ready to send or to change. */
export const STARTER: Record<Problem, string> = {
  start: "I tried to charge, but it did not start.",
  stop: "My charge stopped by itself before it was done.",
  broken: "The charger looks damaged or is switched off.",
  amount: "The amount I was charged looks wrong.",
  refund: "I have not received my refund yet.",
  other: "",
};
export const PROBLEM_NAME = Object.fromEntries(PROBLEMS.map((p) => [p.key, p.title])) as Record<Problem, string>;

/** A photo or PDF picked on the phone, before it is sent. */
export interface Pick {
  uri: string;
  name: string;
  type: string;
}
/** A file in a message, to show: a photo in the bubble, a PDF as a row. */
export interface Shown {
  url: string;
  name: string;
  image: boolean;
}

/** What was reported, and what was written since. The real app makes a support ticket of it. */
export interface Report {
  id: string;
  /** the number the driver sees */
  no: string;
  problem: Problem;
  state: "sent" | "answered" | "closed";
  /** the last answer was read */
  seen: boolean;
  messages: { me: boolean; text: string; at: number; files?: Shown[] }[];
  /** the receipt number of the charge it is about */
  charge?: string;
  at: number;
  /** the stars the driver gave when the chat ended */
  rating?: number;
}

/** "Something else" says nothing without words. */
export const reportOk = (problem: Problem | null, text: string) => !!problem && (problem !== "other" || text.trim().length >= 10);

export const STATE_NAME: Record<Report["state"], string> = { sent: "Sent", answered: "Answered", closed: "Solved" };

/** Design only: what WayTara answers. */
export const SAMPLE_ANSWER: Record<Problem, string> = {
  start: "Thank you for telling us. The charger had lost its connection for a moment. It works again. The whole amount is on its way back to you.",
  stop: "Thank you for telling us. The power at the site went off for 10 minutes. You paid only for what went into your car.",
  broken: "Thank you for telling us. We have switched the charger off and a technician is on the way. Please use another charger until then.",
  amount: "We have checked the charger's record and your payment. Could you tell us what you expected to pay?",
  refund: "Your refund was sent on the day of the charge. Your bank can take up to 7 working days to show it.",
  other: "Thank you for telling us. We have passed it on to the owner of the site.",
};
export const SAMPLE_FOLLOW_UP = "Thank you. We look into it and write to you here.";
