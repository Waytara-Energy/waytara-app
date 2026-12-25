import { describe, expect, it } from "vitest";
import { autoOf, liveOf, stateOf, toCar, toCharger, toCharges, toEntry, toMember, withView, type WireCharge, type WireFound, type WireHistory, type WirePayment, type WireProfile, type WireView } from "./map";

const NOW = Date.parse("2026-12-17T06:00:00Z"); // 11:30 in India
const at = (min: number) => new Date(NOW + min * 60_000).toISOString();
const PHOTOS = "https://files.example/charge-photos";

const found: WireFound = {
  id: "c1", label: "Bay 1", site_id: "s1", site_name: "Lakeview Mall", latitude: 13.05, longitude: 80.21, address: "Vadapalani", rated_kw: 22, price_per_kwh: 16, discount_pct: 25,
  offer: null, free_kwh_day: null, price_now: 12, busy: false, distance_km: 1.2, availability: "free", bookable: true,
  info: { code: "1001", plug: "type2", connectors: 2, mount: "stand" },
  place: { facilities: ["wifi", "restroom", "helipad"], note: null, open_from: "18:00", open_to: "02:00", open_now: false, photos: ["s1/a.jpg"], seller_name: "Lakeview LLP", gst_pct: 18, cashback: { c1: { pct: 5, max: 50 } } },
};
const wallet = { balance: 500, held: 0, postpaid_on: false, postpaid_limit: 0, mandate: null, available: 500, live: true };
const view: WireView = {
  driver: { phone: "+919999900001" },
  charger: { id: "c1", label: "Bay 1", site_id: "s1", site_name: "Lakeview Mall", latitude: null, longitude: null, public: true, price_per_kwh: 16, free_kwh_day: null, discount_pct: 25, offer: null },
  payments_on: true, test_mode: false, access: null, free: null, price_per_kwh: 12, open: null, unused_payment: null, wallet: null, family: null, availability: "plugged", kw: null, kwh_now: null,
};
const charger = toCharger(found, NOW, PHOTOS);

describe("a charger of the list", () => {
  it("shows the price after the discount, the plug and what the site has", () => {
    expect(charger).toMatchObject({ price: 12, was: 16, plug: "Type 2", current: "AC", connectors: 2, code: "1001", bookable: true, gst: 18, seller: "Lakeview LLP", facilities: ["restroom", "wifi"] });
    expect(charger.photos).toEqual([{ uri: `${PHOTOS}/s1/a.jpg` }]);
    expect(charger.offers?.map((o) => o.title)).toEqual(["₹4 less on every kWh", "5% back"]);
  });
  it("opens over midnight", () => expect(charger.open).toEqual([18, 26]));
  it("says when the site is closed now", () => expect(charger.update).toBe("The site is closed at this hour"));
  it("has no price when the owner set none", () => expect(toCharger({ ...found, price_per_kwh: null, price_now: null }, NOW, PHOTOS)).toMatchObject({ noPrice: true, price: 0 }));
  it("tells a registered number what it gets", () => {
    const r = { family: false, billing: "free" as const, daily_kwh: 6, monthly_kwh: null, after_limit: "pay" as const };
    expect(toCharger({ ...found, private: true, registered: r }, NOW, PHOTOS)).toMatchObject({ private: true, allowance: "6 kWh a day free, then ₹12/kWh" });
    expect(toCharger({ ...found, registered: { ...r, billing: "statement" } }, NOW, PHOTOS).offer).toBe("Billed monthly by the site, up to 6 kWh a day");
  });
});

describe("whether it can be used", () => {
  const taken = (from: number, to: number, more = {}) => ({ down: null, back: null, update: null, taken: { from: at(from), to: at(to), block: false, mine: false, ...more } });
  it("is busy while somebody charges or the driver does", () => {
    expect(stateOf("in_use", null, NOW, 25)).toMatchObject({ state: "busy", freeInMin: 25 });
    expect(stateOf("yours", null, NOW)).toMatchObject({ state: "busy", why: "Your car is charging" });
    expect(stateOf("done", null, NOW)).toMatchObject({ state: "busy", why: "Charged, car still plugged in" });
  });
  it("says what the owner says about a charger that is out of order", () => {
    expect(stateOf("offline", { down: "maintenance", back: at(24 * 60), update: null }, NOW)).toMatchObject({ state: "off", down: "maintenance" });
    expect(stateOf("offline", { down: "maintenance", back: at(24 * 60), update: null }, NOW).back).toMatch(/^Back tomorrow/);
    expect(stateOf("offline", { down: "out_of_service", back: at(-5), update: null }, NOW)).toMatchObject({ down: "broken", back: undefined });
  });
  it("is kept for a booking from 5 minutes before it", () => {
    expect(stateOf("offline", taken(4, 60), NOW)).toMatchObject({ state: "busy", why: "Booked until 12:30 pm" });
    expect(stateOf("free", taken(60, 120), NOW)).toMatchObject({ state: "free", update: "Booked from 12:30 pm" });
    // a booking on another day says which day, and its hours
    expect(stateOf("free", taken(24 * 60, 25 * 60), NOW).update).toMatch(/^Booked tomorrow \d/);
    expect(stateOf("free", taken(60, 120, { mine: true }), NOW).update).toBeUndefined();
    expect(stateOf("free", taken(-60, -1), NOW).taken).toBeUndefined();
  });
});

describe("what this driver has there", () => {
  it("pays by UPI at a public charger", () => expect(withView(charger, view, NOW)).toMatchObject({ plugged: true, noUpi: false, noWallet: true, noPay: undefined, price: 12, was: 16 }));
  it("cannot use a private charger without being registered", () => {
    const v = { ...view, charger: { ...view.charger, public: false } };
    expect(withView(charger, v, NOW).noPay).toBe("This charger is only for numbers that the site has registered.");
  });
  it("uses the free kWh of the site first, and nothing when they are used up", () => {
    const access = { status: "active" as const, daily_kwh: 6, monthly_kwh: 100, billing: "free" as const, price_per_kwh: null, after_limit: "stop" as const, ends_at: null };
    const v = { ...view, charger: { ...view.charger, public: false } };
    const use = { used_today: 2, used_month: 97, left_today: 4, left_month: 3 };
    expect(withView(charger, { ...v, access: { ...access, use } }, NOW).free).toMatchObject({ left: 3, from: "access", more: false });
    const gone = withView(charger, { ...v, access: { ...access, use: { ...use, left_today: 0 } } }, NOW);
    expect(gone.free).toBeUndefined();
    expect(gone.noPay).toBe("What the site gives you is used up for now.");
    expect(withView(charger, { ...v, access: { ...access, use, ends_at: at(-1) } }, NOW).free).toBeUndefined();
    expect(withView(charger, { ...v, access: { ...access, use, status: "stopped" } }, NOW).noPay).toMatch(/paused/);
  });
  it("gives a family member no more than the limit and the wallet", () => {
    const use = { left: 5, extra_left: 0, in_hours: true, used_today: 1, used_week: 1, used_month: 1, extra_used: 0 };
    const family = { owner_phone: "", owner_name: "Rahul", use, access: null, wallet, price_per_kwh: 12 };
    expect(withView(charger, { ...view, family }, NOW).family).toEqual({ name: "Rahul", can: 60 });
    expect(withView(charger, { ...view, family: { ...family, use: { ...use, left: null } } }, NOW).family?.can).toBe(500);
    expect(withView(charger, { ...view, family: { ...family, use: { ...use, in_hours: false } } }, NOW).family).toBeUndefined();
  });
  it("offers what was paid and not used", () => expect(withView(charger, { ...view, unused_payment: { id: "p1", kwh_bought: 10, amount: 120 } }, NOW).waiting).toEqual({ payment: "p1", paid: 120, kwh: 10 }));
  it("shows the running charge", () => {
    const open = { session_id: "x", started_at: at(-10), target_kwh: 10, kwh: 2, source: "wallet" as const, payment_id: null, price_per_kwh: 11, amount_held: 110 };
    expect(liveOf(view, charger, undefined)).toBeNull();
    expect(liveOf({ ...view, open, kw: 20, kwh_now: 3 }, charger, undefined)).toMatchObject({ by: "wallet", paid: 110, target: 10, kwh: 3, kw: 20 });
    expect(liveOf({ ...view, open, availability: "offline" }, charger, undefined)).toMatchObject({ lost: true, kwh: 2 });
    // paid by amount on Cashfree, no kWh target: the amount paid buys amount / price
    const byAmount = { ...open, source: "paid" as const, target_kwh: null, amount_held: 100, price_per_kwh: null };
    expect(liveOf({ ...view, open: byAmount, price_per_kwh: 12.8 }, charger, undefined)).toMatchObject({ by: "upi", paid: 100, target: 7.813 });
  });
});

describe("past charges", () => {
  const charge = { id: "aaaabbbb-1", equipment_id: "c1", charger: "Bay 1", site: "Lakeview Mall", started_at: at(-120), ended_at: at(-60), status: "completed", kwh: 5, source: "paid", payment_id: "p1", billing: null, on_account_of: null, stop_reason: "Remote" } as unknown as WireCharge;
  const payment = { id: "p1", kind: "charge", paid_at: at(-125), is_test: false, amount: 120, kwh_bought: 10, price_per_kwh: 12, amount_used: 60, refund_amount: 60, payment_method: "upi", site: "Lakeview Mall", charger: "Bay 1" } as unknown as WirePayment;
  const h = (charges: WireCharge[], payments: WirePayment[]): WireHistory => ({ phone: "", charges, payments });
  it("cost what was used, and the rest went back", () => {
    expect(toCharges(h([charge], [payment]), [charger], [{ session_id: charge.id, stars: 4, text: null }])).toMatchObject([{ no: "AAAABBBB", paid: 120, cost: 60, back: 60, by: "upi", why: "you", stars: 4 }]);
    // the refund is not written down yet
    expect(toCharges(h([charge], [{ ...payment, refund_amount: null }]), [], [])[0].back).toBe(60);
  });
  it("leaves out one that still runs, and a test costs nothing", () => {
    expect(toCharges(h([{ ...charge, ended_at: null }], [payment]), [], [])).toEqual([]);
    expect(toCharges(h([charge], [{ ...payment, is_test: true }]), [], [])[0]).toMatchObject({ test: true, cost: 0, back: 0 });
  });
  it("lists a payment that never became a charge", () => expect(toCharges(h([], [{ ...payment, refund_amount: 120 }]), [], [])).toMatchObject([{ why: "nostart", kwh: 0, cost: 0, back: 120 }]));
});

describe("the account", () => {
  const profile = (mandate: string | null, below: number | null = 200, topup: number | null = 500) =>
    ({ driver: { phone: "", name: null, email: null, postpaid_on: false, postpaid_limit: 0 }, mandate: mandate && { status: mandate, max_amount: 1000, below, topup, created_at: at(-60) }, wallet }) as unknown as WireProfile;
  it("has AutoPay on, waiting, off or refused by the bank, with its amounts", () => {
    expect(autoOf(profile("active"))).toMatchObject({ status: "on", below: 200, topup: 500 });
    expect(autoOf(profile("active", null, null))).toMatchObject({ below: 200, topup: 1000 });
    expect(autoOf(profile("pending")).status).toBe("pending");
    expect(autoOf(profile("refused")).status).toBe("refused");
    expect(autoOf(profile("cancelled")).status).toBe("off");
    expect(autoOf(profile(null)).status).toBe("off");
  });
  it("knows a car of the list, and keeps one that is not", () => {
    expect(toCar({ id: "v1", name: "Tata Nexon EV Creative+ MR", battery_kwh: 30 })).toMatchObject({ id: "v1", brand: "Tata", model: "Nexon EV", kwh: 30 });
    expect(toCar({ id: "v2", name: "Rivian R1", battery_kwh: 105 })).toEqual({ id: "v2", brand: "Rivian", model: "R1", kwh: 105 });
  });
  it("reads a family member's hours and what they used", () => {
    const m = toMember({ id: "m", phone: "+91 90000 00107", name: null, daily_kwh: 6, weekly_kwh: null, monthly_kwh: null, hours_from: "06:30", hours_to: "22:00", carry_forward: false, extra_kwh: 0, use: { left: 2, extra_left: 0, in_hours: true, used_today: 3.94, used_week: 0, used_month: 0, extra_used: 0 } });
    expect(m).toMatchObject({ phone: "9000000107", name: "9000000107", hours: { from: 390, to: 1320 }, used: { day: 3.9 } });
  });
  it("names what happened in the wallet", () => {
    const e = { id: "e", kind: "cashback" as const, amount: 12, is_test: false, note: null, created_at: at(0), by_phone: null, payment_method: null, site: "Lakeview Mall" };
    expect(toEntry(e)).toMatchObject({ kind: "add", text: "Cashback from Lakeview Mall", amount: 12 });
    expect(toEntry({ ...e, kind: "withdraw", amount: -12 })).toMatchObject({ kind: "out", text: "Back to your bank" });
  });
});
