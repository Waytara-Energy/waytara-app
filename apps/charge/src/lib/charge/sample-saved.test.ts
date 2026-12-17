import { describe, expect, it } from "vitest";
import { savedCall, shrink, stateOf, talk, type Place, type Saved } from "./sample-saved";

const NOW = Date.parse("2026-12-17T06:00:00Z");
const MIN = 60_000;
const place: Place = {
  names: (e) => (e === "a" || e === "b" ? { charger: e, site: "Mall", bookable: e === "a" } : null),
  cars: [{ id: "v1", name: "Tata Nexon EV", plate: null, battery_kwh: 45 }],
  members: [],
  balance: 100,
  taken: (e) => (e === "a" ? [{ from: NOW + 300 * MIN, to: NOW + 360 * MIN }] : []),
};
let n = 0;
/** Runs calls one after the other, as the server does with the cookie; gives the last answer. */
function run(calls: [string, Record<string, unknown>][], s: Saved = {}) {
  let r: ReturnType<typeof savedCall> = null;
  for (const [fn, a] of calls) {
    r = savedCall(fn, a, s, place, NOW, () => `id${++n}`);
    if (r && "saved" in r && r.saved) s = r.saved;
  }
  return { r: r!, s };
}
const book = (min: number, minutes = 60, car = "v1", e = "a"): [string, Record<string, unknown>] => ["charge_booking_create", { p_equipment: e, p_vehicle: car, p_start: new Date(NOW + min * MIN).toISOString(), p_minutes: minutes }];

describe("sample bookings follow the real rules", () => {
  it("books a free time and lists it", () => {
    const { r } = run([book(60), ["charge_bookings_mine", {}]]);
    expect(r).toMatchObject({ data: [{ equipment_id: "a", car: "Tata Nexon EV", state: "booked" }] });
  });
  it.each([
    ["a charger that cannot be booked", [book(60, 60, "v1", "b")], /cannot be booked/],
    ["a time that others have", [book(330)], /taken/],
    ["a time that is over", [book(-30)], /over/],
    ["more than 6 hours", [book(400, 390)], /6 hours/],
    ["two at once with one car", [book(60), book(90)], /another booking/],
    ["the same time with another car", [book(60), book(90, 60, "v2")], /taken/],
    ["a fourth one for a car", [book(0), book(60), book(120), book(180)], /3 bookings/],
  ])("refuses %s", (_, calls, why) => {
    const { r } = run(calls as [string, Record<string, unknown>][]);
    expect("error" in r && r.error).toMatch(why);
  });
  it("lets one start where another ends, and a cancelled one is free again", () => {
    expect(run([book(60), book(120)]).r).toHaveProperty("data");
    const first = run([book(60)]);
    expect(run([["charge_booking_cancel", { p_id: first.s.bookings![0].id }], book(60)], first.s).r).toHaveProperty("data");
  });
  it("is missed 5 minutes after it began", () => {
    const b = { id: "x", equipment_id: "a", vehicle_id: "v1", start: NOW, end: NOW + 60 * MIN, state: "booked" as const };
    expect([stateOf(b, NOW + 5 * MIN), stateOf(b, NOW + 6 * MIN)]).toEqual(["booked", "missed"]);
  });
  it("keeps a car that is booked", () => {
    const { r } = run([book(60), ["charge_vehicle_remove", { p_id: "v1" }]]);
    expect(r).toHaveProperty("error");
  });
});

describe("other things that are saved", () => {
  it("answers a report after a few seconds, unread until it is opened", () => {
    const { s } = run([["charge_report_create", { p_problem: "start", p_text: "It did not start" }]]);
    const r = s.reports![0];
    expect(talk(r, NOW + 1000)).toMatchObject({ state: "sent", seen: true });
    expect(talk(r, NOW + 9000)).toMatchObject({ state: "answered", seen: false, messages: [{ me: true }, { me: false }] });
    expect(talk({ ...r, seen: NOW + 9000, closed: true }, NOW + 9000)).toMatchObject({ state: "closed", seen: true });
  });
  it("rates a charge once; the newest counts", () => {
    const rate = (stars: number): [string, Record<string, unknown>] => ["charge_review_save", { p_session: "x", p_stars: stars, p_text: "" }];
    expect(run([rate(2), rate(5), ["charge_reviews_mine", {}]]).r).toEqual({ data: [{ session_id: "x", stars: 5, text: null }] });
  });
  it("takes out no more than there is", () => expect(run([["charge_wallet_withdraw", { p_amount: 101 }]]).r).toHaveProperty("error"));
  it("leaves other calls alone", () => expect(savedCall("charge_view", {}, {}, place, NOW, () => "")).toBeNull());
  it("drops the oldest so that it fits into a cookie", () => expect(shrink({ reviews: Array.from({ length: 30 }, (_, i) => ({ session_id: `${i}`, stars: 5, text: null, at: i })) }).reviews).toHaveLength(12));
});
