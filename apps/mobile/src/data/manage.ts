// Charger management (the app's second mode, for site owners and their team). DESIGN ONLY: everything here is made up and lives in the phone.
// Later the same shapes come from WayTara's server: WayTara admin sets each person's role and gives them sites and chargers.

export type Role = "owner" | "manager" | "operator" | "viewer" | "unit";
/** operate: start, stop, maintenance · people: the whitelist · offers: offers and discounts · price: prices, booking, public · money: payments and payouts · team: who has which role */
export type Right = "operate" | "people" | "offers" | "price" | "money" | "team";

export const ROLES: Record<Role, { title: string; text: string; rights: Right[] }> = {
  owner: { title: "Owner", text: "Everything at the site: chargers, people, offers, prices, money and the team", rights: ["operate", "people", "offers", "price", "money", "team"] },
  manager: { title: "Manager", text: "Runs the chargers, people, offers, prices and payments", rights: ["operate", "people", "offers", "price", "money"] },
  operator: { title: "Operator", text: "Starts and stops charges, turns a charger off for maintenance", rights: ["operate"] },
  viewer: { title: "Viewer", text: "Sees the chargers and what they do, changes nothing", rights: [] },
  unit: { title: "Unit admin", text: "A store, flat, office or room: only its own chargers, people and offers", rights: ["people", "offers"] },
};

export type Kind = "mall" | "apartment" | "hotel" | "office";
export const KIND_NAME: Record<Kind, string> = { mall: "Mall", apartment: "Apartment", hotel: "Hotel", office: "Office" };
/** What a unit is called at each kind of site. */
export const UNIT_NAME: Record<Kind, { one: string; many: string }> = {
  mall: { one: "Store", many: "Stores and offices" },
  apartment: { one: "Flat", many: "Flats" },
  hotel: { one: "Room", many: "Rooms" },
  office: { one: "Team", many: "Teams" },
};

export type Status = "free" | "charging" | "booked" | "offline" | "fault" | "maintenance";
export type Session = { who: string; phone: string; car: string; start: number; kw: number; by: "UPI" | "Wallet" | "Free" | "Monthly bill"; staff?: boolean };
/** A peak or off-peak price: on these days, between these times (minutes after midnight; from > to runs past midnight), ₹/kWh before GST. */
export type Band = { days: "all" | "weekdays" | "weekends"; hours: [number, number]; price: number };
/** What the site's owner or manager tells drivers: a notice, the way in, up to 5 amenities, the opening hours. */
export type SiteInfo = { notice: string | null; note: string | null; facilities: string[]; hours: [number, number] | null; weekend: [number, number] | null };
export const NO_INFO: SiteInfo = { notice: null, note: null, facilities: [], hours: null, weekend: null };

export type MCharger = {
  id: string;
  name: string;
  kw: number;
  plug: "CCS2" | "Type 2";
  price: number;
  status: Status;
  public: boolean;
  booking: boolean;
  /** opening hours, minutes after midnight; null: always open */
  hours: [number, number] | null;
  /** peak and off-peak prices; outside them the usual price */
  bands?: Band[];
  session?: Session;
  /** what went wrong, or when it was last heard from */
  note?: string;
  today: { kwh: number; money: number; charges: number };
};

/** How a person on the whitelist pays. */
export type Billing = { kind: "free" } | { kind: "usual" } | { kind: "discount"; pct: number } | { kind: "price"; price: number } | { kind: "bill"; price: number };
export type Person = {
  id: string;
  name: string;
  phone: string;
  /** Employee, Customer, Resident, Guest, Family, Visitor */
  label: string;
  unitId: string | null;
  /** null: every charger the list is for */
  chargers: string[] | null;
  billing: Billing;
  day: number | null;
  month: number | null;
  /** from and to, as days since today (0 is today); null: no end */
  until: number | null;
  /** minutes after midnight; null: any time */
  hours: [number, number] | null;
  after: "stop" | "pay";
  paused: boolean;
  used: { day: number; month: number };
  /** asked for more kWh */
  asks?: number;
};

export type Unit = { id: string; name: string; admin: { name: string; phone: string }; chargers: string[]; month: number | null; used: number };

export type OfferKind = "pct" | "price" | "free";
export type Offer = {
  id: string;
  title: string;
  kind: OfferKind;
  value: number;
  /** everyone, a unit's people, or one kind of person */
  who: { all: true } | { unit: string } | { label: string };
  days: "all" | "weekdays" | "weekends";
  hours: [number, number] | null;
  /** days left; null: no end */
  until: number | null;
  /** per person per day, kWh or times; null: no cap */
  cap: number | null;
  /** who pays for it: the site, or the unit that made it */
  by: string | null;
  on: boolean;
  used: number;
};

export type MBooking = { id: string; charger: string; who: string; car: string; at: number; minutes: number; state: "coming" | "started" | "missed" | "cancelled" };
export type Payment = { id: string; at: number; who: string; charger: string; kwh: number; amount: number; refund: number; by: "UPI" | "Wallet" | "Card" };
export type Payout = { id: string; at: number; amount: number; state: "paid" | "next" };
export type Review = { id: string; stars: number; text: string; who: string; at: number };
export type Report = { id: string; problem: string; charger: string; at: number; state: "open" | "answered"; answer?: string };
export type TeamMember = { id: string; name: string; phone: string; role: Role; chargers: string[] | null; unitId?: string; asked?: boolean };

export type Site = {
  id: string;
  name: string;
  area: string;
  kind: Kind;
  gst: string | null;
  /** the GST added to its prices, in %: 18 registered, 0 not registered. Not given: 18 */
  gstRate?: number;
  /** what drivers see about the site, set by its owner or manager */
  info?: SiteInfo;
  chargers: MCharger[];
  units: Unit[];
  people: Person[];
  offers: Offer[];
  bookings: MBooking[];
  payments: Payment[];
  payouts: Payout[];
  month: { kwh: number; money: number; charges: number; fee: number; refunds: number };
  reviews: Review[];
  reports: Report[];
  team: TeamMember[];
  /** drivers not on the list who asked to charge at a private charger (Request access), waiting for an answer */
  joins?: Join[];
};

/** A driver who asked for access to a private charger: for how much, on which charger. */
export type Join = { id: string; name: string; phone: string; charger: string; kwh: number; amount: number | null; note: string | null; at: number };

/** Who is looking: their role and what they were given, per site. */
export type Seat = { role: Role; chargers: string[] | null; unitId?: string };
export type Persona = { id: string; name: string; text: string; seats: Record<string, Seat> };

/** A kind of person, for many of them: Employees, Staff. */
export const plural = (label: string) => (label === "Staff" ? "Staff" : label === "Family" ? "Family members" : `${label}s`);

export const can = (seat: Seat, right: Right) => ROLES[seat.role].rights.includes(right);

// ---- texts ---------------------------------------------------------------------------------------------------------------------------------------

export const STATUS: Record<Status, { title: string; tint: "green" | "blue" | "amber" | "grey" | "red" }> = {
  free: { title: "Free", tint: "green" },
  charging: { title: "Charging", tint: "blue" },
  booked: { title: "Booked", tint: "amber" },
  offline: { title: "Offline", tint: "grey" },
  fault: { title: "Fault", tint: "red" },
  maintenance: { title: "Maintenance", tint: "amber" },
};

export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const hoursText = (h: [number, number] | null, none = "Any time") => (h ? `${hhmm(h[0])} to ${hhmm(h[1])}` : none);
/** "6 pm", "6:30 am", "midnight": a time as drivers read it. */
export const clockText = (m: number) => {
  const h = Math.floor(m / 60) % 24;
  const min = m % 60;
  if (h === 0 && min === 0) return "midnight";
  if (h === 12 && min === 0) return "noon";
  return `${h % 12 || 12}${min ? `:${String(min).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};
export const DAY_NAME: Record<Band["days"], string> = { all: "Every day", weekdays: "Mon to Fri", weekends: "Sat and Sun" };
/** "Mon to Fri, 6 pm to 10 pm": when a band applies. */
export const bandWhen = (b: Band) => `${DAY_NAME[b.days]}, ${clockText(b.hours[0])} to ${clockText(b.hours[1])}`;
/** Whether two bands share a minute (on a weekday or a weekend day). */
export function bandsOverlap(a: Band, b: Band) {
  const days = (x: Band) => (x.days === "all" ? ["wd", "we"] : x.days === "weekdays" ? ["wd"] : ["we"]);
  if (!days(a).some((d) => days(b).includes(d))) return false;
  const inside = (x: Band, m: number) => (x.hours[0] < x.hours[1] ? m >= x.hours[0] && m < x.hours[1] : m >= x.hours[0] || m < x.hours[1]);
  for (let m = 0; m < 1440; m += 15) if (inside(a, m) && inside(b, m)) return true;
  return false;
}

/** The number for people who may see it; others see only its end. */
export const phoneFor = (phone: string, full: boolean) => (full ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : `+91 ••••• ${phone.slice(-5)}`);

export function billingText(b: Billing, usual: number): string {
  if (b.kind === "free") return "Free";
  if (b.kind === "usual") return `Usual price, ₹${usual}/kWh`;
  if (b.kind === "discount") return `${b.pct}% off`;
  if (b.kind === "price") return `₹${b.price}/kWh`;
  return `Monthly bill, ₹${b.price}/kWh`;
}

export function personText(p: Person, usual: number): string {
  const lim = [p.day ? `${p.day} kWh a day` : null, p.month ? `${p.month} kWh a month` : null].filter(Boolean).join(", ");
  return [billingText(p.billing, usual), lim || null, p.until === null ? null : p.until <= 0 ? "ends today" : `${p.until} days left`].filter(Boolean).join(" · ");
}

export function offerText(o: Offer): string {
  const what = o.kind === "pct" ? `${o.value}% off` : o.kind === "price" ? `₹${o.value}/kWh` : `${o.value} kWh free`;
  const when = [o.days === "all" ? null : o.days === "weekdays" ? "Mon to Fri" : "Sat and Sun", o.hours ? hoursText(o.hours) : null].filter(Boolean).join(", ");
  return [what, when || "any time", o.until === null ? null : `${o.until} days left`].filter(Boolean).join(" · ");
}

/** A charge that is running: what it has given so far. */
export function sessionNow(s: Session, price: number, now: number) {
  const hours = Math.max(0, now - s.start) / 3_600_000;
  const kwh = Math.round(s.kw * hours * 10) / 10;
  return { kwh, cost: s.by === "Free" ? 0 : Math.round(kwh * price), minutes: Math.floor(hours * 60) };
}

// ---- the sample ------------------------------------------------------------------------------------------------------------------------------------

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** The sample, made from the time it is opened, so it always looks like today. */
export function sampleSites(now = Date.now()): Site[] {
  const ago = (m: number) => now - m * MIN;
  const at = (days: number, hour: number, minute = 0) => {
    const d = new Date(now + days * DAY);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  };
  const ch = (id: string, name: string, kw: number, price: number, status: Status, more: Partial<MCharger> = {}): MCharger => ({
    id,
    name,
    kw,
    plug: kw >= 30 ? "CCS2" : "Type 2",
    price,
    status,
    public: true,
    booking: false,
    hours: null,
    today: { kwh: 0, money: 0, charges: 0 },
    ...more,
  });
  const person = (id: string, name: string, phone: string, label: string, more: Partial<Person> = {}): Person => ({
    id,
    name,
    phone,
    label,
    unitId: null,
    chargers: null,
    billing: { kind: "free" },
    day: null,
    month: null,
    until: null,
    hours: null,
    after: "stop",
    paused: false,
    used: { day: 0, month: 0 },
    ...more,
  });
  const pay = (id: string, mins: number, who: string, charger: string, kwh: number, price: number, by: Payment["by"], paidAbove = 0): Payment => {
    const cost = Math.round(kwh * price);
    return { id, at: ago(mins), who, charger, kwh, amount: cost + paidAbove, refund: paidAbove, by };
  };
  const payouts = (base: number): Payout[] => [
    { id: "po0", at: at(1, 11), amount: base, state: "next" },
    { id: "po1", at: at(0, 11) - DAY, amount: Math.round(base * 0.86), state: "paid" },
    { id: "po2", at: at(0, 11) - 2 * DAY, amount: Math.round(base * 1.12), state: "paid" },
    { id: "po3", at: at(0, 11) - 3 * DAY, amount: Math.round(base * 0.71), state: "paid" },
  ];

  const mall: Site = {
    id: "lakeview",
    name: "Lakeview Mall",
    area: "100 Feet Road, Vadapalani",
    kind: "mall",
    gst: "33ABCDE1234F1Z5",
    chargers: [
      ch("m1", "B2 · DC 1", 60, 22, "charging", { booking: true, hours: [600, 1380], bands: [{ days: "weekdays", hours: [1080, 1320], price: 26 }], session: { who: "Karthik S", phone: "9999900021", car: "Tata Nexon EV", start: ago(26), kw: 48, by: "UPI" }, today: { kwh: 96.4, money: 2121, charges: 4 } }),
      ch("m2", "B2 · DC 2", 60, 22, "free", { booking: true, hours: [600, 1380], today: { kwh: 61.0, money: 1342, charges: 3 } }),
      ch("m3", "B2 · AC 3", 22, 16, "booked", { booking: true, hours: [600, 1380], note: "Booked for 25 min from now", today: { kwh: 18.2, money: 291, charges: 1 } }),
      ch("m4", "B2 · AC 4", 22, 16, "fault", { hours: [600, 1380], note: "Earth fault since 09:40. WayTara is told.", today: { kwh: 6.1, money: 98, charges: 1 } }),
      ch("m5", "B2 · AC 5", 22, 16, "charging", { hours: [600, 1380], session: { who: "Meena R", phone: "9999900031", car: "MG Windsor EV", start: ago(64), kw: 7.2, by: "Free" }, today: { kwh: 23.9, money: 0, charges: 2 } }),
      ch("m6", "B2 · AC 6", 22, 16, "offline", { public: false, hours: [600, 1380], note: "Last heard from 40 min ago", today: { kwh: 0, money: 0, charges: 0 } }),
    ],
    units: [
      { id: "u-cafe", name: "Brew Lane Café", admin: { name: "Divya M", phone: "9999900030" }, chargers: ["m5", "m6"], month: 300, used: 184.6 },
      { id: "u-trend", name: "TrendHub Fashion", admin: { name: "Imran K", phone: "9999900040" }, chargers: ["m4"], month: 200, used: 61.2 },
      { id: "u-cine", name: "Starline Cinemas", admin: { name: "Rekha P", phone: "9999900050" }, chargers: ["m3", "m4"], month: null, used: 96.0 },
      { id: "u-nimbus", name: "Nimbus Tech, level 5", admin: { name: "Arvind N", phone: "9999900060" }, chargers: ["m4", "m5", "m6"], month: 600, used: 402.5 },
    ],
    people: [
      person("p1", "Meena R", "9999900031", "Employee", { unitId: "u-cafe", day: 10, month: 120, hours: [480, 1380], used: { day: 7.7, month: 64.3 } }),
      person("p2", "Joseph A", "9999900032", "Employee", { unitId: "u-cafe", day: 10, month: 120, used: { day: 0, month: 41.0 } }),
      person("p3", "Lakshmi V", "9999900033", "Customer", { unitId: "u-cafe", billing: { kind: "discount", pct: 25 }, day: 15, until: 30, after: "pay", used: { day: 0, month: 12.4 } }),
      person("p4", "Imran K", "9999900040", "Employee", { unitId: "u-trend", billing: { kind: "price", price: 12 }, month: 150, used: { day: 0, month: 61.2 } }),
      person("p5", "Rekha P", "9999900050", "Employee", { unitId: "u-cine", day: 20, used: { day: 0, month: 48.0 }, asks: 10 }),
      person("p6", "Arvind N", "9999900060", "Employee", { unitId: "u-nimbus", billing: { kind: "bill", price: 14 }, month: 200, used: { day: 12.0, month: 162.0 } }),
      person("p7", "Sowmya J", "9999900061", "Employee", { unitId: "u-nimbus", billing: { kind: "bill", price: 14 }, month: 200, used: { day: 0, month: 118.5 } }),
      person("p8", "Harish B", "9999900062", "Employee", { unitId: "u-nimbus", billing: { kind: "bill", price: 14 }, month: 200, paused: true, used: { day: 0, month: 122.0 } }),
      person("p9", "Security desk", "9999900070", "Staff", { billing: { kind: "free" }, chargers: ["m6"], day: 5, used: { day: 0, month: 3.0 } }),
    ],
    offers: [
      { id: "o1", title: "Weekday shoppers", kind: "pct", value: 20, who: { all: true }, days: "weekdays", hours: [660, 1020], until: null, cap: null, by: null, on: true, used: 214 },
      { id: "o2", title: "Café customers, first 5 kWh free", kind: "free", value: 5, who: { unit: "u-cafe" }, days: "all", hours: null, until: 12, cap: 5, by: "u-cafe", on: true, used: 38 },
      { id: "o3", title: "After the late show", kind: "price", value: 14, who: { unit: "u-cine" }, days: "all", hours: [1260, 1380], until: null, cap: null, by: "u-cine", on: true, used: 22 },
      { id: "o4", title: "Diwali week", kind: "pct", value: 30, who: { all: true }, days: "all", hours: null, until: 0, cap: null, by: null, on: false, used: 611 },
    ],
    bookings: [
      { id: "b1", charger: "m3", who: "Priya N", car: "Hyundai Creta Electric", at: now + 25 * MIN, minutes: 60, state: "coming" },
      { id: "b2", charger: "m1", who: "Rahul T", car: "BYD Atto 3", at: now + 140 * MIN, minutes: 45, state: "coming" },
      { id: "b3", charger: "m2", who: "Fathima Z", car: "Tata Punch EV", at: at(1, 11, 30), minutes: 60, state: "coming" },
      { id: "b4", charger: "m1", who: "Karthik S", car: "Tata Nexon EV", at: ago(30), minutes: 60, state: "started" },
      { id: "b5", charger: "m2", who: "Vignesh R", car: "Mahindra BE 6", at: ago(150), minutes: 30, state: "missed" },
    ],
    payments: [
      pay("y1", 18, "Ganesh P", "m2", 24.8, 22, "UPI", 54),
      pay("y2", 75, "Anitha S", "m1", 31.5, 22, "Wallet"),
      pay("y3", 140, "Suresh K", "m3", 18.2, 16, "UPI", 109),
      pay("y4", 205, "Nisha V", "m1", 22.0, 22, "Card"),
      pay("y5", 320, "Rohit M", "m2", 36.2, 22, "UPI"),
      pay("y6", 1500, "Kavitha L", "m1", 28.4, 22, "Wallet"),
    ],
    payouts: payouts(5420),
    month: { kwh: 2961.4, money: 58_240, charges: 212, fee: 1048, refunds: 6380 },
    reviews: [
      { id: "r1", stars: 5, text: "Easy to find on B2, charged while we watched a film.", who: "Priya N", at: ago(600) },
      { id: "r2", stars: 4, text: "Good speed. Signs to the chargers could be bigger.", who: "Rahul T", at: ago(2 * 1440) },
      { id: "r3", stars: 2, text: "AC 4 was not working.", who: "Suresh K", at: ago(3 * 1440) },
    ],
    reports: [
      { id: "t1", problem: "Charger stopped by itself", charger: "m4", at: ago(200), state: "open" },
      { id: "t2", problem: "Paid but the charge did not start", charger: "m2", at: ago(4 * 1440), state: "answered", answer: "The money went back the same day." },
    ],
    team: [
      { id: "t-owner", name: "Sanjay R", phone: "9999900010", role: "owner", chargers: null },
      { id: "t-kavya", name: "Kavya S", phone: "9999900011", role: "manager", chargers: null },
      { id: "t-ravi", name: "Ravi T", phone: "9999900012", role: "operator", chargers: ["m1", "m2", "m3"] },
      { id: "t-deepa", name: "Deepa G", phone: "9999900013", role: "viewer", chargers: null },
      { id: "t-divya", name: "Divya M", phone: "9999900030", role: "unit", chargers: ["m5", "m6"], unitId: "u-cafe" },
      { id: "t-imran", name: "Imran K", phone: "9999900040", role: "unit", chargers: ["m4"], unitId: "u-trend" },
    ],
  };

  const flats: Site = {
    id: "marina",
    name: "Marina Heights Apartments",
    area: "Santhome High Road, Santhome",
    kind: "apartment",
    gst: null,
    chargers: [
      ch("a1", "Bay 1", 7.4, 12, "charging", { public: false, session: { who: "Ashok V", phone: "9999900101", car: "Tata Tiago EV", start: ago(95), kw: 3.3, by: "Monthly bill" }, today: { kwh: 11.4, money: 0, charges: 2 } }),
      ch("a2", "Bay 2", 7.4, 12, "free", { public: false, today: { kwh: 6.0, money: 0, charges: 1 } }),
      ch("a3", "Bay 3", 7.4, 12, "maintenance", { public: false, note: "Turned off by Sanjay R for cleaning", today: { kwh: 0, money: 0, charges: 0 } }),
      ch("a4", "Visitors", 22, 18, "free", { booking: true, hours: [420, 1320], today: { kwh: 14.2, money: 256, charges: 1 } }),
    ],
    units: [
      { id: "f1a", name: "Flat 1A", admin: { name: "Ashok V", phone: "9999900101" }, chargers: ["a1"], month: 150, used: 98.4 },
      { id: "f2c", name: "Flat 2C", admin: { name: "Gayathri S", phone: "9999900102" }, chargers: ["a2"], month: 150, used: 22.0 },
      { id: "f4b", name: "Flat 4B", admin: { name: "Naveen K", phone: "9999900103" }, chargers: ["a2", "a3"], month: 120, used: 71.6 },
      { id: "f5d", name: "Flat 5D", admin: { name: "Shalini R", phone: "9999900104" }, chargers: ["a3"], month: null, used: 0 },
    ],
    people: [
      person("q1", "Ashok V", "9999900101", "Resident", { unitId: "f1a", billing: { kind: "bill", price: 9 }, used: { day: 9.2, month: 98.4 } }),
      person("q2", "Lalitha V", "9999900105", "Family", { unitId: "f1a", billing: { kind: "bill", price: 9 }, day: 8, used: { day: 0, month: 12.0 } }),
      person("q3", "Naveen K", "9999900103", "Resident", { unitId: "f4b", billing: { kind: "bill", price: 9 }, used: { day: 0, month: 71.6 } }),
      person("q4", "Mohan (driver)", "9999900106", "Staff", { unitId: "f4b", billing: { kind: "bill", price: 9 }, hours: [360, 1260], day: 15, used: { day: 0, month: 20.4 } }),
      person("q5", "Kiran (guest of 4B)", "9999900107", "Guest", { unitId: "f4b", billing: { kind: "free" }, day: 10, until: 2, used: { day: 0, month: 0 } }),
      person("q6", "Gayathri S", "9999900102", "Resident", { unitId: "f2c", billing: { kind: "bill", price: 9 }, used: { day: 6.0, month: 22.0 } }),
    ],
    offers: [{ id: "o5", title: "Residents' visitors, 10 kWh free", kind: "free", value: 10, who: { label: "Guest" }, days: "weekends", hours: null, until: null, cap: 10, by: null, on: true, used: 9 }],
    bookings: [{ id: "b6", charger: "a4", who: "Kiran (guest of 4B)", car: "Kia EV6", at: at(1, 9), minutes: 90, state: "coming" }],
    payments: [pay("y7", 260, "Visitor", "a4", 14.2, 18, "UPI", 44)],
    payouts: payouts(256),
    month: { kwh: 612.0, money: 4_890, charges: 88, fee: 86, refunds: 410 },
    reviews: [],
    reports: [],
    team: [
      { id: "t-sec", name: "Sanjay R", phone: "9999900010", role: "owner", chargers: null },
      { id: "t-assoc", name: "Residents' association", phone: "9999900108", role: "manager", chargers: null },
      { id: "t-naveen", name: "Naveen K", phone: "9999900103", role: "unit", chargers: ["a2", "a3"], unitId: "f4b" },
    ],
  };

  const hotel: Site = {
    id: "palm",
    name: "Palm Court Hotel",
    area: "GST Road, Guindy",
    kind: "hotel",
    gst: "33PQRSX6789L1Z2",
    chargers: [
      ch("h1", "Porch · DC", 60, 21, "charging", { booking: true, session: { who: "Room 204 guest", phone: "9999900201", car: "BMW iX1", start: ago(18), kw: 41, by: "Free" }, today: { kwh: 72.0, money: 840, charges: 3 } }),
      ch("h2", "Basement · AC 1", 22, 17, "free", { today: { kwh: 15.0, money: 255, charges: 1 } }),
      ch("h3", "Basement · AC 2", 22, 17, "free", { public: false, today: { kwh: 0, money: 0, charges: 0 } }),
    ],
    units: [
      { id: "r204", name: "Room 204", admin: { name: "Front desk", phone: "9999900200" }, chargers: ["h1", "h2", "h3"], month: 30, used: 21.0 },
      { id: "r311", name: "Room 311", admin: { name: "Front desk", phone: "9999900200" }, chargers: ["h2", "h3"], month: 30, used: 0 },
      { id: "rban", name: "Banquet: Sharma wedding", admin: { name: "Events team", phone: "9999900203" }, chargers: ["h1", "h2"], month: 200, used: 44.0 },
    ],
    people: [
      person("g1", "Room 204 guest", "9999900201", "Guest", { unitId: "r204", billing: { kind: "free" }, month: 30, until: 2, used: { day: 12.3, month: 21.0 } }),
      person("g2", "Room 311 guest", "9999900202", "Guest", { unitId: "r311", billing: { kind: "free" }, month: 30, until: 0, used: { day: 0, month: 0 } }),
      person("g3", "Wedding guests (list)", "9999900204", "Visitor", { unitId: "rban", billing: { kind: "discount", pct: 50 }, day: 20, until: 1, after: "pay", used: { day: 0, month: 44.0 } }),
      person("g4", "Duty manager", "9999900205", "Staff", { chargers: ["h3"], billing: { kind: "free" }, day: 8, used: { day: 0, month: 30.0 } }),
    ],
    offers: [{ id: "o6", title: "Restaurant guests", kind: "pct", value: 15, who: { all: true }, days: "all", hours: [720, 1380], until: null, cap: null, by: null, on: true, used: 57 }],
    bookings: [{ id: "b7", charger: "h1", who: "Ananya B", car: "Volvo EX40", at: now + 90 * MIN, minutes: 45, state: "coming" }],
    payments: [pay("y8", 40, "Restaurant guest", "h2", 15.0, 17, "UPI"), pay("y9", 410, "Walk-in", "h1", 40.0, 21, "Card", 60)],
    payouts: payouts(1095),
    month: { kwh: 1210.5, money: 18_960, charges: 74, fee: 341, refunds: 1220 },
    reviews: [{ id: "r4", stars: 5, text: "Charged during dinner, the valet plugged it in.", who: "Ananya B", at: ago(5 * 1440) }],
    reports: [],
    team: [
      { id: "t-gm", name: "Sanjay R", phone: "9999900010", role: "owner", chargers: null },
      { id: "t-desk", name: "Front desk", phone: "9999900200", role: "manager", chargers: null },
      { id: "t-valet", name: "Valet desk", phone: "9999900206", role: "operator", chargers: ["h1"] },
    ],
  };

  const office: Site = {
    id: "waytara",
    name: "WayTara Office",
    area: "Luz Church Road, Mylapore",
    kind: "office",
    gst: "33WAYTA1234R1Z9",
    chargers: [
      ch("w1", "ZEV Point", 7.4, 15, "free", { public: false, today: { kwh: 8.0, money: 0, charges: 1 } }),
      ch("w2", "Gate DC", 30, 20, "charging", { booking: true, session: { who: "Visitor", phone: "9999900301", car: "Tata Curvv EV", start: ago(12), kw: 27, by: "Wallet" }, today: { kwh: 33.0, money: 660, charges: 2 } }),
    ],
    units: [
      { id: "tm-eng", name: "Engineering", admin: { name: "Arun", phone: "9999900302" }, chargers: ["w1"], month: 250, used: 132.0 },
      { id: "tm-sales", name: "Sales", admin: { name: "Priya", phone: "9999900303" }, chargers: ["w1", "w2"], month: 150, used: 40.5 },
    ],
    people: [
      person("e1", "Arun", "9999900302", "Employee", { unitId: "tm-eng", day: 10, used: { day: 8.0, month: 72.0 } }),
      person("e2", "Priya", "9999900303", "Employee", { unitId: "tm-sales", day: 10, used: { day: 0, month: 40.5 } }),
      person("e3", "Test number", "9999900001", "Employee", { unitId: "tm-eng", day: 10, used: { day: 0, month: 60.0 } }),
    ],
    offers: [],
    bookings: [],
    payments: [pay("y10", 12, "Visitor", "w2", 20.0, 20, "Wallet"), pay("y11", 300, "Visitor", "w2", 13.0, 20, "UPI", 40)],
    payouts: payouts(660),
    month: { kwh: 402.0, money: 5_120, charges: 39, fee: 92, refunds: 300 },
    reviews: [],
    reports: [],
    team: [
      { id: "t-w1", name: "WayTara admin", phone: "9999900300", role: "owner", chargers: null },
      { id: "t-w2", name: "Arun", phone: "9999900302", role: "unit", chargers: ["w1"], unitId: "tm-eng" },
    ],
  };

  // a unit's use this month is what its people used
  for (const s of [mall, flats, hotel, office]) for (const u of s.units) u.used = Math.round(s.people.filter((p) => p.unitId === u.id).reduce((a, p) => a + p.used.month, 0) * 10) / 10;
  return [mall, flats, hotel, office];
}

/** Who can be tried in the design, to see what each role sees. */
export const PERSONAS: Persona[] = [
  {
    id: "owner",
    name: "Sanjay R",
    text: "Owner of a mall, an apartment and a hotel",
    seats: { lakeview: { role: "owner", chargers: null }, marina: { role: "owner", chargers: null }, palm: { role: "owner", chargers: null }, waytara: { role: "viewer", chargers: null } },
  },
  { id: "manager", name: "Kavya S", text: "Manager at Lakeview Mall", seats: { lakeview: { role: "manager", chargers: null } } },
  { id: "operator", name: "Ravi T", text: "Operator for three chargers at the mall", seats: { lakeview: { role: "operator", chargers: ["m1", "m2", "m3"] } } },
  { id: "viewer", name: "Deepa G", text: "Viewer at Lakeview Mall, changes nothing", seats: { lakeview: { role: "viewer", chargers: null } } },
  { id: "store", name: "Divya M", text: "Brew Lane Café, a store in the mall", seats: { lakeview: { role: "unit", chargers: ["m5", "m6"], unitId: "u-cafe" } } },
  { id: "flat", name: "Naveen K", text: "Flat 4B at Marina Heights", seats: { marina: { role: "unit", chargers: ["a2", "a3"], unitId: "f4b" } } },
];

// ---- who may see what --------------------------------------------------------------------------------------------------------------------------------
// The app only hides; the server must check the same rules for every read and change (see the test of these rules).

/** The chargers this seat may see: the ones they were given, or all of the site. */
export const chargersOf = (site: Site, seat: Seat) => (seat.chargers ? site.chargers.filter((c) => seat.chargers!.includes(c.id)) : site.chargers);
export const seesCharger = (seat: Seat, id: string) => !seat.chargers || seat.chargers.includes(id);

/** A person on the list: a unit admin sees only the unit's own; someone with only some chargers sees those who may charge on one of them. */
export function seesPerson(site: Site, seat: Seat, p: Person): boolean {
  if (seat.role === "unit") return p.unitId === seat.unitId;
  if (!seat.chargers) return true;
  const theirs = p.chargers ?? (p.unitId ? (unitOf(site, p.unitId)?.chargers ?? []) : site.chargers.map((c) => c.id));
  return theirs.some((id) => seat.chargers!.includes(id));
}
export const peopleOf = (site: Site, seat: Seat) => site.people.filter((p) => seesPerson(site, seat, p));

/** A unit admin sees only their own offers; the others see all of the site's. */
export const seesOffer = (seat: Seat, o: Offer) => seat.role !== "unit" || o.by === seat.unitId;
export const offersOf = (site: Site, seat: Seat) => site.offers.filter((o) => seesOffer(seat, o));
export const unitOf = (site: Site, id: string | null | undefined) => site.units.find((u) => u.id === id) ?? null;
/** A unit admin sees only their own unit (as their home); someone with only some chargers sees the units on those chargers. */
export const seesUnit = (seat: Seat, u: Unit) => (seat.role === "unit" ? seat.unitId === u.id : !seat.chargers || u.chargers.some((id) => seat.chargers!.includes(id)));
export const unitsOf = (site: Site, seat: Seat) => site.units.filter((u) => seesUnit(seat, u));

/** May this seat change this person (null: add one)? A unit admin only the unit's own people. */
export const mayEdit = (seat: Seat, p: Person | null) => can(seat, "people") && (seat.role !== "unit" || !p || p.unitId === seat.unitId);
export const mayEditOffer = (seat: Seat, o: Offer | null) => can(seat, "offers") && (seat.role !== "unit" || !o || o.by === seat.unitId);
/** Units are made and changed by the site's owner or manager only. */
export const mayEditUnit = (seat: Seat) => can(seat, "people") && seat.role !== "unit";

export type PageName = "home" | "charger" | "people" | "offers" | "units" | "bookings" | "money" | "ratings" | "team";
/** Which pages a seat may open, also by typing the address. */
export function mayOpen(seat: Seat, page: PageName): boolean {
  switch (page) {
    case "units":
    case "ratings":
      return seat.role !== "unit";
    case "money":
      return seat.role === "unit" || can(seat, "money");
    case "team":
      return can(seat, "team");
    default:
      return true;
  }
}
