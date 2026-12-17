// What drivers report and how they rate a site: shared by the customer dashboard, WayTara's admin and the charge app. Client-safe.
// The database keeps them in charge_reports and charge_reviews (migrations 20270101000000, 20270102000000).

export type Problem = "start" | "stop" | "broken" | "amount" | "refund" | "other";
export const PROBLEM_TEXT: Record<Problem, string> = {
  start: "Charging did not start",
  stop: "It stopped by itself",
  broken: "The charger is damaged or off",
  amount: "The amount is wrong",
  refund: "A refund is missing",
  other: "Something else",
};

export type ReportState = "sent" | "answered" | "closed";

export interface ReportMessage {
  id: number;
  /** written by the driver; otherwise by WayTara */
  me: boolean;
  text: string;
  at: string;
}

export interface Report {
  id: string;
  /** the number the driver sees */
  no: number;
  problem: Problem;
  state: ReportState;
  closed_by: "driver" | "waytara" | null;
  equipment_id: string | null;
  charger: string | null;
  site_id: string | null;
  site: string | null;
  session_id: string | null;
  created_at: string;
  updated_at: string;
  messages: ReportMessage[];
  who: string | null;
}

/** avg of 1 to 5; stars: how many gave 5, 4, 3, 2 and 1 */
export interface Rating {
  avg: number;
  count: number;
  stars: [number, number, number, number, number];
}

/** A review as every driver sees it. */
export interface PublicReview {
  name: string;
  stars: number;
  at: string;
  text: string;
  reply: string | null;
}

/** The rating of a list of reviews; null when there is none. Hidden ones do not count. */
export function ratingOf(list: readonly { stars: number; hidden?: boolean }[]): Rating | null {
  const shown = list.filter((r) => !r.hidden);
  if (!shown.length) return null;
  const n = (s: number) => shown.filter((r) => r.stars === s).length;
  return { avg: Math.round((shown.reduce((a, r) => a + r.stars, 0) / shown.length) * 10) / 10, count: shown.length, stars: [n(5), n(4), n(3), n(2), n(1)] };
}
