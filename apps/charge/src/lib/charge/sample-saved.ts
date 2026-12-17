// What somebody saves while the sample data is on (sample.ts): their name, cars, bookings, reports, ratings, limits, family and test money. It is kept in a
// cookie of that browser, never in the database. The rules are the ones of the real functions (migrations 20261230 and 20261231), as far as the screens show them.

export interface SavedBooking {
  id: string;
  equipment_id: string;
  vehicle_id: string;
  start: number;
  end: number;
  state: "booked" | "used" | "cancelled";
}
export interface SavedReport {
  id: string;
  no: number;
  problem: string;
  session: string | null;
  at: number;
  /** when the driver last looked at it */
  seen: number;
  closed?: boolean;
  said: { text: string; at: number }[];
}
export interface SavedMember {
  id: string;
  phone: string;
  name: string | null;
  daily_kwh: number | null;
  weekly_kwh: number | null;
  monthly_kwh: number | null;
  hours_from: string | null;
  hours_to: string | null;
  carry_forward: boolean;
  extra_kwh: number;
}
export interface SavedCar {
  id: string;
  name: string;
  plate: string | null;
  battery_kwh: number | null;
}
export interface Saved {
  name?: string | null;
  email?: string | null;
  limits?: { daily_kwh: number | null; weekly_kwh: number | null; monthly_kwh: number | null };
  cars?: SavedCar[];
  bookings?: SavedBooking[];
  reports?: SavedReport[];
  reviews?: { session_id: string; stars: number; text: string | null; at: number }[];
  members?: SavedMember[];
  /** the family member left the account */
  left?: boolean;
  /** test money added (above 0) or taken out */
  money?: { amount: number; at: number }[];
}

const MIN = 60_000;
export const HOLD = 5 * MIN;
/** WayTara answers a sample report after this long */
export const ANSWER = 8000;
const CARS_MAX = 10;
const BOOKINGS_MAX = 3;

type Result = { data: unknown; saved?: Saved } | { error: string; code?: string };
const no = (error: string, code = "55000"): Result => ({ error, code });

/** A booking nobody came to counts as missed 5 minutes after it began. */
export const stateOf = (b: SavedBooking, now: number) => (b.state === "booked" && now > b.start + HOLD ? "missed" : b.state);
export const openBookings = (s: Saved, now: number) => (s.bookings ?? []).filter((b) => stateOf(b, now) === "booked");

/** The messages of both sides: WayTara answers every one of the driver's after a few seconds. */
export function talk(r: SavedReport, now: number) {
  const messages = r.said.flatMap((m, i) => [
    ...(m.text ? [{ me: true, text: m.text, at: m.at }] : []),
    ...(now > m.at + ANSWER ? [{ me: false, text: i ? "Thank you, we have passed this on to the site. They will look at it today." : "Thank you for telling us. We have checked the charger from here and it works again. Please try it, and write to us here if it does not.", at: m.at + ANSWER }] : []),
  ]);
  const answered = now > r.said[r.said.length - 1].at + ANSWER;
  const last = messages[messages.length - 1]?.at ?? r.at;
  return { messages, state: r.closed ? "closed" : answered ? "answered" : "sent", seen: !answered || r.seen >= last };
}

export interface Place {
  /** the charger's and the site's name, or null when it is not known */
  names: (equipment: string) => { charger: string; site: string; bookable: boolean } | null;
  /** the first cars, before anything was saved */
  cars: SavedCar[];
  /** the family as it was before anything was saved */
  members: SavedMember[];
  /** the sample wallet can be used */
  balance: number;
  /** times others have booked there */
  taken: (equipment: string) => { from: number; to: number }[];
}

const numOr = (v: unknown) => (typeof v === "number" ? v : null);

/** Answers a call that saves or reads something of the driver's; null: it is not one of these. `newId` makes an id that was not used before. */
export function savedCall(fn: string, a: Record<string, unknown>, s: Saved, w: Place, now: number, newId: () => string): Result | null {
  const cars = s.cars ?? w.cars;
  const members = s.members ?? w.members;
  const bookings = s.bookings ?? [];
  const reports = s.reports ?? [];
  switch (fn) {
    case "charge_driver_settings": {
      const p = (a.p ?? {}) as Record<string, unknown>;
      const next: Saved = { ...s };
      if ("name" in p) next.name = p.name as string | null;
      if ("email" in p) next.email = p.email as string | null;
      const l = { daily_kwh: "my_daily_kwh", weekly_kwh: "my_weekly_kwh", monthly_kwh: "my_monthly_kwh" } as const;
      if (Object.values(l).some((k) => k in p)) next.limits = { daily_kwh: numOr(p.my_daily_kwh), weekly_kwh: numOr(p.my_weekly_kwh), monthly_kwh: numOr(p.my_monthly_kwh) };
      return { data: true, saved: next };
    }

    case "charge_vehicles_mine":
      return { data: cars };
    case "charge_vehicle_save": {
      const p = (a.p ?? {}) as Record<string, unknown>;
      const id = typeof a.p_id === "string" ? a.p_id : null;
      const car = { name: String(p.name ?? "Car"), plate: (p.plate ?? null) as string | null, battery_kwh: numOr(p.battery_kwh) };
      if (id) return { data: id, saved: { ...s, cars: cars.map((c) => (c.id === id ? { ...c, ...car } : c)) } };
      if (cars.length >= CARS_MAX) return no(`At most ${CARS_MAX} cars.`, "54000");
      const made = newId();
      return { data: made, saved: { ...s, cars: [...cars, { id: made, ...car }] } };
    }
    case "charge_vehicle_remove":
      if (openBookings(s, now).some((b) => b.vehicle_id === a.p_id)) return no("This car has a booking. Cancel the booking first.");
      return { data: true, saved: { ...s, cars: cars.filter((c) => c.id !== a.p_id) } };

    case "charge_bookings_mine":
      return {
        data: [...bookings]
          .sort((x, y) => y.start - x.start)
          .map((b) => {
            const n = w.names(b.equipment_id);
            return { id: b.id, equipment_id: b.equipment_id, charger: n?.charger ?? null, site: n?.site ?? "", vehicle_id: b.vehicle_id, car: cars.find((c) => c.id === b.vehicle_id)?.name ?? null, start_at: new Date(b.start).toISOString(), end_at: new Date(b.end).toISOString(), state: stateOf(b, now) };
          }),
      };
    case "charge_booking_times": {
      const at = String(a.p_equipment);
      const n = w.names(at);
      if (!n) return no("This charger was not found.", "P0002");
      const span = (from: number, to: number, mine: boolean) => ({ from: new Date(from).toISOString(), to: new Date(to).toISOString(), mine });
      const taken = [...w.taken(at).map((t) => span(t.from, t.to, false)), ...openBookings(s, now).filter((b) => b.equipment_id === at).map((b) => span(b.start, b.end, true))];
      return { data: { bookable: n.bookable, days: 7, hold_minutes: 5, early_minutes: 15, open: [], taken: taken.sort((x, y) => x.from.localeCompare(y.from)) } };
    }
    case "charge_booking_create": {
      const at = String(a.p_equipment);
      const start = Date.parse(String(a.p_start));
      const end = start + Number(a.p_minutes) * MIN;
      const n = w.names(at);
      const meets = (from: number, to: number) => from < end && to > start;
      const mine = openBookings(s, now);
      if (!n?.bookable) return no("This charger cannot be booked.", "42501");
      if (!(Number(a.p_minutes) >= 30 && Number(a.p_minutes) <= 360)) return no("Choose between 30 minutes and 6 hours.");
      if (start < now - HOLD) return no("This time is over. Choose a later one.");
      if (mine.filter((b) => b.vehicle_id === a.p_vehicle).length >= BOOKINGS_MAX) return no(`This car has ${BOOKINGS_MAX} bookings already.`, "54000");
      if (mine.some((b) => b.vehicle_id === a.p_vehicle && meets(b.start, b.end))) return no("This car has another booking at that time.");
      if (w.taken(at).some((t) => meets(t.from, t.to)) || mine.some((b) => b.equipment_id === at && meets(b.start, b.end))) return no("This time is taken. Choose another one.");
      const id = newId();
      return { data: id, saved: { ...s, bookings: [...bookings, { id, equipment_id: at, vehicle_id: String(a.p_vehicle), start, end, state: "booked" }] } };
    }
    case "charge_booking_cancel":
      return { data: true, saved: { ...s, bookings: bookings.map((b) => (b.id === a.p_id ? { ...b, state: "cancelled" } : b)) } };

    case "charge_reports_mine":
      return { data: [...reports].reverse().map((r) => ({ id: r.id, no: r.no, problem: r.problem, session_id: r.session, created_at: new Date(r.at).toISOString(), ...withDates(talk(r, now)) })) };
    case "charge_report_create": {
      const id = newId();
      return { data: { id }, saved: { ...s, reports: [...reports, { id, no: 4100 + reports.length + 1, problem: String(a.p_problem), session: typeof a.p_session === "string" ? a.p_session : null, at: now, seen: now, said: [{ text: short(a.p_text), at: now }] }] } };
    }
    case "charge_report_write":
      return { data: true, saved: { ...s, reports: reports.map((r) => (r.id === a.p_id ? { ...r, seen: now, said: [...r.said, { text: short(a.p_text), at: now }] } : r)) } };
    case "charge_report_mark":
      return { data: true, saved: { ...s, reports: reports.map((r) => (r.id === a.p_id ? { ...r, seen: now, closed: r.closed || a.p_close === true } : r)) } };

    case "charge_reviews_mine":
      return { data: (s.reviews ?? []).map(({ session_id, stars, text }) => ({ session_id, stars, text })) };
    case "charge_review_save":
      return { data: true, saved: { ...s, reviews: [...(s.reviews ?? []).filter((r) => r.session_id !== a.p_session), { session_id: String(a.p_session), stars: Number(a.p_stars), text: short(a.p_text) || null, at: now }] } };

    case "charge_family_save": {
      const phone = String(a.p_phone);
      const was = members.find((m) => m.phone === phone);
      if (!was && members.length >= 3) return no("At most 3 people.", "54000");
      const m: SavedMember = { id: was?.id ?? newId(), phone, name: (a.p_name as string | null) ?? null, daily_kwh: numOr(a.p_daily_kwh), weekly_kwh: numOr(a.p_weekly_kwh), monthly_kwh: numOr(a.p_monthly_kwh), hours_from: (a.p_hours_from as string | null) ?? null, hours_to: (a.p_hours_to as string | null) ?? null, carry_forward: a.p_carry_forward === true, extra_kwh: was?.extra_kwh ?? 0 };
      return { data: m.id, saved: { ...s, members: was ? members.map((x) => (x.id === was.id ? m : x)) : [...members, m] } };
    }
    case "charge_family_extra":
      return { data: true, saved: { ...s, members: members.map((m) => (m.id === a.p_id ? { ...m, extra_kwh: m.extra_kwh + (numOr(a.p_kwh) ?? 0) } : m)) } };
    case "charge_family_remove":
      return { data: true, saved: a.p_id ? { ...s, members: members.filter((m) => m.id !== a.p_id) } : { ...s, left: true } };

    case "charge_topup_create": {
      const id = newId();
      const amount = Number(a.p_amount);
      return { data: { id, order_id: "WTC-SAMPLE-TOPUP", amount, test: true }, saved: { ...s, money: [...(s.money ?? []), { amount, at: now }] } };
    }
    case "charge_wallet_withdraw": {
      const amount = Number(a.p_amount);
      if (amount > w.balance) return no("There is not that much in your wallet.");
      return { data: true, saved: { ...s, money: [...(s.money ?? []), { amount: -amount, at: now }] } };
    }
  }
  return null;
}

/** a cookie holds little: sample texts are kept short */
const short = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 240) : "");
const withDates = (t: ReturnType<typeof talk>) => ({ ...t, messages: t.messages.map((m) => ({ ...m, at: new Date(m.at).toISOString() })) });

/** The oldest things are dropped until it fits into a cookie. */
export function shrink(s: Saved): Saved {
  const drop = <T>(list: T[] | undefined, keep: number) => (list && list.length > keep ? list.slice(-keep) : list);
  return { ...s, bookings: drop(s.bookings, 12), reports: drop(s.reports, 4)?.map((r) => ({ ...r, said: r.said.slice(-4) })), reviews: drop(s.reviews, 12), money: drop(s.money, 12) };
}
