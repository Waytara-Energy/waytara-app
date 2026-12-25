import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import type { PostgrestError } from "@supabase/supabase-js";
import type { Answer } from "../live/api";
import type {
  Availability,
  Source,
  WireBooking,
  WireCar,
  WireCharge,
  WireEntry,
  WireFound,
  WireHistory,
  WireMember,
  WirePayment,
  WirePlace,
  WireProfile,
  WireReport,
  WireStatus,
  WireView,
  WireWallet,
} from "../live/map";
import { SERVER_KEY, SERVER_URL, server } from "./client";
import { ON_PHONE } from "./storage";

// The answers the app's live store expects from WayTara's website (/api/c/...), worked out from WayTara's own Supabase instead. The screens and
// the live store stay as they are; only where the data comes from changes. Everything a driver may see or do is checked by the database.

type Data = Record<string, unknown>;
type Res = Answer<Data>;
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const ok = (data: unknown, status = 200): Res => ({ ok: true, status, data: data as Res["data"] });
const no = (error: string, status = 400, more: Data = {}): Res => ({ ok: false, status, data: { error, ...more } as Res["data"] });
const OUT = () => no("Sign in first.", 401, { signedOut: true });

/** The sign-in kept on this phone. With no internet an old sign-in cannot be renewed: that is no answer (caught below as "cannot be reached"),
 * not a sign-out, so the app keeps the driver signed in and tries again when the phone is back online. */
async function current() {
  const { data, error } = await server().auth.getSession();
  if (!data.session && error && isAuthRetryableFetchError(error)) throw error;
  return data.session;
}
const LATER = "This is not connected on WayTara's new server yet.";

/** What the database said, in words a driver can read: its own sentences, or a general one. */
function said(e: PostgrestError | null, other = "That did not work. Please try again."): string {
  if (!e) return other;
  if (e.code === "P0001" && e.message) return e.message;
  if (e.code === "42501") return "You cannot do that.";
  return other;
}

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const hhmm = (m: number | null | undefined) => (m === null || m === undefined ? null : `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
const minutes = (t: unknown) => {
  if (typeof t !== "string" || !/^\d{1,2}:\d{2}/.test(t)) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const ten = (p: string) => p.replace(/\D/g, "").slice(-10);
const plus91 = (p: unknown) => (typeof p === "string" && ten(p).length === 10 ? `+91${ten(p)}` : null);
const kmBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

/** The payments function on WayTara's own Supabase (it holds the Cashfree keys): its answer as the app expects it. */
async function payments(path: string, body?: Data): Promise<Res> {
  const token = (await current())?.access_token;
  if (!token) return OUT();
  const r = await fetch(`${SERVER_URL}/functions/v1/payments/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${token}`, apikey: SERVER_KEY, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const d = (await r.json().catch(() => ({}))) as Data;
  return r.ok ? ok(d) : no(typeof d.error === "string" ? d.error : "Payments cannot be reached right now. Try again.", r.status);
}

/** Road distance from Ola Maps, through the distance function on WayTara's own Supabase (it holds the Ola key). */
async function distance(body?: Data): Promise<Res> {
  const session = await current().catch(() => null);
  const r = await fetch(`${SERVER_URL}/functions/v1/distance`, {
    method: "POST",
    headers: { Authorization: `Bearer ${session?.access_token ?? SERVER_KEY}`, apikey: SERVER_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  }).catch(() => null);
  const d = ((await r?.json().catch(() => null)) ?? { roads: [] }) as Data;
  return ok(r?.ok ? d : { roads: [] });
}

/** The road route to one charger from Ola Maps, through the route function on WayTara's own Supabase (it holds the Ola key). */
async function route(body?: Data): Promise<Res> {
  const session = await current().catch(() => null);
  const r = await fetch(`${SERVER_URL}/functions/v1/route`, {
    method: "POST",
    headers: { Authorization: `Bearer ${session?.access_token ?? SERVER_KEY}`, apikey: SERVER_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  }).catch(() => null);
  const d = ((await r?.json().catch(() => null)) ?? { line: [] }) as Data;
  return ok(r?.ok ? d : { line: [] });
}

/** Who is signed in, or null. */
async function me() {
  return (await current())?.user ?? null;
}

// ---- chargers -----------------------------------------------------------------------------------------------------------------------------------

const CHARGER = `id, site_id, code, name, current, power_kw, mount, price_per_kwh, booking_enabled, is_public, open_from, open_to, status, down, back_text,
  sites(name, area, address, lat, lng, facilities, update_text, note, open_from, open_to, weekend_from, weekend_to, seller_name, seller_gstin, gst_rate, test_mode, listing, site_photos(path, position)),
  connectors(number, type, status, plugged), price_bands(days, hours_from, hours_to, price_per_kwh)`;
const PLUG: Record<string, string> = { type2: "type2", ccs2: "ccs2", chademo: "chademo", gbt: "gbt", bharat_ac001: "bharat_ac", bharat_dc001: "bharat_dc", socket_16a: "socket_16a" };
const BUSY = new Set(["charging", "suspended", "finishing", "reserved"]);
const DOWN = new Set(["offline", "unavailable", "faulted"]);
const OPEN = ["pending", "starting", "charging", "stopping"];

/** The hours, in minutes after midnight; open all day when not set. */
function openNow(from: number | null, to: number | null, at = new Date()) {
  if (from === null || to === null) return true;
  const ist = new Date(at.getTime() + 330 * 60_000);
  const m = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return to > from ? m >= from && m < to : m >= from || m < to;
}
function placeOf(c: Row, q: Row | null): WirePlace {
  const s = c.sites ?? {};
  const weekendSet = s.weekend_from !== null && s.weekend_from !== undefined;
  const from = c.open_from ?? s.open_from;
  const to = c.open_to ?? s.open_to;
  const ist = new Date(Date.now() + 330 * 60_000).getUTCDay();
  const weekend = ist === 0 || ist === 6;
  return {
    facilities: s.facilities ?? [],
    note: s.note ?? null,
    open_from: hhmm(from),
    open_to: hhmm(to),
    weekend: !weekendSet ? "same" : s.weekend_from === s.weekend_to ? "closed" : "hours",
    weekend_from: hhmm(s.weekend_from),
    weekend_to: hhmm(s.weekend_to),
    open_now: weekend && weekendSet ? s.weekend_from !== s.weekend_to && openNow(s.weekend_from, s.weekend_to) : openNow(from, to),
    photos: [...(s.site_photos ?? [])].sort((a: Row, b: Row) => a.position - b.position).map((p: Row) => p.path),
    seller_name: s.seller_name ?? null,
    gst_pct: q ? num(q.gst_rate) : num(s.gst_rate),
    cashback: null,
  };
}
function availabilityOf(c: Row, mine: boolean): Availability {
  if (mine) return "yours";
  if (c.down || DOWN.has(c.status)) return "offline";
  // the charge is over and the car is still in: taken, but not charging (the owner and the driver are told after a while)
  if (c.status === "finishing" || (c.connectors ?? []).some((x: Row) => x.status === "finishing")) return "done";
  if (BUSY.has(c.status)) return "in_use";
  const plugged = (c.connectors ?? []).some((x: Row) => x.plugged) || c.status === "preparing";
  return plugged ? "plugged" : "free";
}
type Taken = { starts_at: string; ends_at: string; kept_by_site: boolean; mine: boolean };
function statusOf(c: Row, taken: Taken[]): WireStatus {
  const t = taken.find((x) => Date.parse(x.ends_at) > Date.now());
  return {
    down: c.down === "maintenance" ? "maintenance" : c.down === "broken" ? "out_of_service" : null,
    // when it works again, as the site wrote it ("Back on Saturday, 10 am"), apart from the site's own notice
    back: c.down ? (c.back_text ?? null) : null,
    update: c.sites?.update_text ?? null,
    taken: t ? { from: t.starts_at, to: t.ends_at, block: t.kept_by_site, mine: t.mine } : null,
  };
}
const discountOf = (q: Row | null) => {
  const p = num(q?.price);
  const l = num(q?.list_price);
  return p !== null && l && l > p ? Math.round((1 - p / l) * 100) : null;
};
/** On the site's list, free or billed monthly, or on a family account. Paid at a price of its own: not "registered", the price shows. */
function registeredOf(q: Row | null): WireFound["registered"] {
  if (!q?.can_charge) return null;
  const bill = q.monthly_bill === true;
  if (!q.entry_id && !q.family_member_id) return null;
  if (!bill && q.rule !== "free" && !q.family_member_id) return null;
  return { family: !!q.family_member_id, billing: bill ? "statement" : "free", daily_kwh: null, monthly_kwh: null, after_limit: "pay" };
}

function found(c: Row, q: Row | null, offers: Map<string, string>, rating: WireFound["rating"], taken: Taken[], mine: boolean, at: { lat: number; lng: number } | null): WireFound {
  const s = c.sites ?? {};
  const lat = num(s.lat);
  const lng = num(s.lng);
  const plugs = [...(c.connectors ?? [])].sort((a: Row, b: Row) => a.number - b.number);
  return {
    id: c.id,
    label: c.name,
    site_id: c.site_id,
    site_name: s.name ?? "",
    latitude: lat,
    longitude: lng,
    address: [s.area, s.address].filter(Boolean)[0] ?? null,
    rated_kw: num(c.power_kw),
    price_per_kwh: q ? (num(q.list_price) ?? num(c.price_per_kwh)) : num(c.price_per_kwh),
    discount_pct: discountOf(q),
    offer: q?.offer_id ? (offers.get(q.offer_id) ?? null) : null,
    free_kwh_day: null,
    price_now: q ? num(q.price) : num(c.price_per_kwh),
    bands: c.price_bands?.length ? c.price_bands : null,
    price_usual: num(c.price_per_kwh),
    busy: BUSY.has(c.status),
    distance_km: at && lat !== null && lng !== null ? Math.round(kmBetween(at, { lat, lng }) * 10) / 10 : null,
    availability: availabilityOf(c, mine),
    status: statusOf(c, taken),
    rating,
    place: placeOf(c, q),
    info: { code: c.code, plug: plugs[0] ? (PLUG[plugs[0].type] ?? null) : null, connectors: plugs.length || 1, mount: c.mount ?? null },
    private: !c.is_public || s.listing !== "public",
    registered: registeredOf(q),
    bookable: c.booking_enabled === true,
  };
}

async function ratings(): Promise<Map<string, NonNullable<WireFound["rating"]>>> {
  const { data } = await server().from("reviews").select("charger_id, stars").eq("hidden", false).limit(5000);
  const by = new Map<string, number[]>();
  for (const r of data ?? []) by.set(r.charger_id, [...(by.get(r.charger_id) ?? []), Number(r.stars)]);
  const out = new Map<string, NonNullable<WireFound["rating"]>>();
  for (const [id, s] of by) {
    const stars = [5, 4, 3, 2, 1].map((n) => s.filter((x) => x === n).length) as [number, number, number, number, number];
    out.set(id, { avg: Math.round((s.reduce((a, b) => a + b, 0) / s.length) * 10) / 10, count: s.length, stars });
  }
  return out;
}
async function quote(id: string): Promise<Row | null> {
  const { data } = await server().rpc("charger_quote", { p_charger: id });
  return (data as Row) ?? null;
}
async function takenAt(id: string): Promise<Taken[]> {
  const { data } = await server().rpc("charger_taken", { p_charger: id });
  return (data as Taken[]) ?? [];
}
async function offerTitles(): Promise<Map<string, string>> {
  const { data } = await server().from("offers").select("id, title").eq("active", true);
  return new Map((data ?? []).map((o) => [o.id as string, o.title as string]));
}
async function myOpen(uid: string | undefined): Promise<Row[]> {
  if (!uid) return [];
  const { data } = await server().from("sessions").select("*").eq("user_id", uid).in("status", OPEN).order("created_at", { ascending: false });
  return data ?? [];
}

async function find(params: URLSearchParams): Promise<Res> {
  const u = await me();
  const lat = num(params.get("lat"));
  const lng = num(params.get("lng"));
  const at = lat !== null && lng !== null ? { lat, lng } : null;
  const q = params.get("q")?.trim().toLowerCase();
  let read = server().from("chargers").select(CHARGER).is("retired_at", null);
  if (q) read = read.eq("code", q);
  // one call for the price and booked times of every charger this driver may see (was two calls per charger)
  const [{ data, error }, stars, offers, open, quotes, waits] = await Promise.all([
    read,
    ratings(),
    u ? offerTitles() : Promise.resolve(new Map<string, string>()),
    myOpen(u?.id),
    u ? server().rpc("driver_quotes") : Promise.resolve({ data: null, error: null }),
    // about how many minutes until each charger in use is free (only the minutes, never who charges)
    server().rpc("chargers_free_in"),
  ]);
  const wait = new Map(((waits.data as Row[] | null) ?? []).map((w) => [w.charger_id as string, num(w.minutes)]));
  if (error || quotes.error) return no("The chargers could not be read. Try again.", 502);
  // a team member also reads their site's private chargers; the driver map shows only those they may charge at
  const per = (quotes.data ?? null) as Record<string, { quote: Row | null; taken: Taken[] }> | null;
  const list = (data ?? [])
    .filter((c: Row) => !per || c.id in per)
    .map((c: Row) => ({ ...found(c, per?.[c.id]?.quote ?? null, offers, stars.get(c.id) ?? null, per?.[c.id]?.taken ?? [], open.some((s) => s.charger_id === c.id), at), free_in_min: wait.get(c.id) ?? null }));
  list.sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
  return ok({ chargers: list });
}

// ---- one charger, for this driver -------------------------------------------------------------------------------------------------------------

/** Test sites take no money: what was "paid" is kept here until the charge starts. */
const testPaid = new Map<string, { id: string; amount: number; kwh: number }>();

/** The AutoPay on the wallet, from the same row. */
let autoRow: WireProfile["mandate"] = null;
async function walletOf(): Promise<WireWallet> {
  const { data } = await server().from("my_wallet").select("*").maybeSingle();
  autoRow = data?.autopay ? { status: data.autopay, max_amount: num(data.autopay_limit) ?? 0, below: num(data.autopay_below), topup: num(data.autopay_topup), created_at: "" } : null;
  return {
    balance: num(data?.balance) ?? 0,
    held: num(data?.held) ?? 0,
    postpaid_on: false,
    postpaid_limit: 0,
    mandate: null,
    available: num(data?.spendable) ?? 0,
    live: true,
  };
}
const sourceOf = (s: Row): Source =>
  s.pay_method === "monthly_bill" || (s.pay_method === "free" && s.access_entry_id)
    ? "access"
    : s.pay_method === "free"
      ? "free"
      : s.pay_method === "family"
        ? "family"
        : s.pay_method === "wallet" || s.pay_method === "autopay"
          ? "wallet"
          : "paid";

/** What the driver paid for this charger and has not used yet (paid on Cashfree, the charge not started). */
async function unusedPayment(id: string, price: number | null) {
  const { data } = await server().rpc("my_unused_payment", { p_charger: id });
  const p = (data as Row[] | null)?.[0];
  if (!p) return null;
  const amount = Number(p.amount);
  return { id: String(p.id), amount, kwh: price ? Math.round((amount / price) * 1000) / 1000 : 0, method: String(p.method ?? "upi") };
}

/** Somebody stands at the charger. At a sample charger, for a test account, a pretend car plugs in (store review). */
async function here(body?: Data): Promise<Res> {
  const id = typeof body?.id === "string" ? body.id : null;
  if (id && (await me())) await server().rpc("sample_plug_in", { p_charger: id });
  return ok({});
}

/** A scanned code this driver cannot see: if it is a private charger, just enough to say so and to ask its owner. */
async function privateOf(params: URLSearchParams): Promise<Res> {
  if (!(await me())) return OUT();
  const { data, error } = await server().rpc("private_charger", { p_key: params.get("key") ?? "" });
  if (error) return no("WayTara cannot be reached. Try again.", 502);
  return ok({ charger: data ?? null });
}
/** Asks a private charger's owner for access, for this many kWh. */
async function ask(body?: Data): Promise<Res> {
  if (!(await me())) return OUT();
  const { data, error } = await server().rpc("ask_access", {
    p_charger: String(body?.id ?? ""),
    p_kwh: Number(body?.kwh),
    p_amount: body?.amount == null ? null : Number(body.amount),
    p_note: typeof body?.note === "string" ? body.note : null,
  });
  if (error) return no(error.code === "P0001" && error.message ? error.message : "The request could not be sent. Try again.");
  return ok({ id: data });
}
/** Takes back a request that still waits for the owner. */
async function cancelAsk(body?: Data): Promise<Res> {
  if (!(await me())) return OUT();
  const { error } = await server().rpc("cancel_ask", { p_ask: String(body?.id ?? "") });
  return error ? no("That did not work. Please try again.") : ok({});
}
/** The driver's requests that wait for an owner. */
async function myAsks(): Promise<Res> {
  const u = await me();
  if (!u) return OUT();
  const { data, error } = await server().from("access_asks").select("id, charger_id, kwh, amount, created_at, sites(name)").eq("user_id", u.id).eq("status", "pending").order("created_at", { ascending: false });
  if (error) return no("WayTara cannot be reached. Try again.", 502);
  return ok({ asks: (data ?? []).map((a: Row) => ({ id: a.id, chargerId: a.charger_id, site: a.sites?.name ?? "", kwh: Number(a.kwh), amount: a.amount == null ? null : Number(a.amount), at: Date.parse(a.created_at) })) });
}

async function view(id: string | null): Promise<Res> {
  const u = await me();
  if (!u) return OUT();
  if (!id) return no("Choose a charger.");
  const db = server();
  const [{ data: c0 }, q, taken, open, wallet, offers, profile] = await Promise.all([
    db.from("chargers").select(CHARGER).eq("id", id).maybeSingle(),
    quote(id),
    takenAt(id),
    myOpen(u.id),
    walletOf(),
    offerTitles(),
    db.from("profiles").select("phone").eq("id", u.id).maybeSingle(),
  ]);
  const c = c0 as Row | null;
  if (!c || !q) return no("We do not know this charger.", 404);
  const run = open.find((s) => s.charger_id === id) ?? null;
  const entry = q.entry_id ? (await db.from("access_entries").select("day_kwh, month_kwh, price_rule, after_limit, valid_until, paused").eq("id", q.entry_id).maybeSingle()).data : null;
  const freeLeft = num(q.free_kwh);
  const onList = !!entry && (q.rule === "free" || q.monthly_bill === true);
  const f = found(c, q, offers, null, taken, !!run, null);
  const paid = testPaid.get(id) ?? (await unusedPayment(id, num(q.price)));
  const v: WireView = {
    driver: { phone: profile.data?.phone ?? "" },
    charger: {
      id,
      label: c.name,
      site_id: c.site_id,
      site_name: c.sites?.name ?? "",
      latitude: num(c.sites?.lat),
      longitude: num(c.sites?.lng),
      public: !f.private,
      price_per_kwh: f.price_per_kwh,
      free_kwh_day: null,
      discount_pct: f.discount_pct,
      offer: f.offer,
    },
    payments_on: q.can_charge === true,
    test_mode: q.test === true,
    access: onList
      ? {
          status: entry.paused ? "stopped" : "active",
          daily_kwh: num(entry.day_kwh),
          monthly_kwh: num(entry.month_kwh),
          billing: q.monthly_bill ? "statement" : "free",
          price_per_kwh: num(q.price),
          after_limit: entry.after_limit === "stop" ? "stop" : "pay",
          use: { used_today: 0, used_month: 0, left_today: freeLeft, left_month: null },
          ends_at: entry.valid_until ?? null,
        }
      : null,
    free: null,
    price_per_kwh: num(q.price),
    open: run
      ? {
          session_id: run.id,
          started_at: run.started_at ?? run.created_at,
          target_kwh: num(run.target_kwh),
          kwh: num(run.kwh),
          source: sourceOf(run),
          payment_id: run.payment_id,
          price_per_kwh: num(run.price_per_kwh),
          amount_held: num(run.prepaid),
        }
      : null,
    unused_payment: paid ? { id: paid.id, kwh_bought: paid.kwh, amount: paid.amount } : null,
    wallet,
    family: null,
    place: f.place,
    availability: f.availability ?? "free",
    status: f.status,
    kw: run ? num(run.power_kw) : null,
    kwh_now: run ? num(run.kwh) : null,
  };
  return ok(v);
}

// ---- a charge -------------------------------------------------------------------------------------------------------------------------------------

async function pay(body: Data): Promise<Res> {
  if (!(await me())) return OUT();
  const id = String(body.equipment ?? "");
  const amount = num(body.amount) ?? 0;
  const q = await quote(id);
  if (!q?.can_charge) return no(q?.why_not ?? "You cannot charge here.");
  if (amount < 10) return no("Choose an amount of at least ₹10.");
  if (!q.test) return payments("order", { purpose: "charge", amount, charger: id });
  const price = num(q.price) ?? 0;
  testPaid.set(id, { id: `test-${crypto.randomUUID()}`, amount, kwh: price ? Math.round((amount / price) * 1000) / 1000 : 0 });
  return ok({ order_id: "", payment_session_id: "", mode: "sandbox", test: true });
}

async function start(body: Data): Promise<Res> {
  if (!(await me())) return OUT();
  const id = String(body.equipment ?? "");
  const source = String(body.source ?? "");
  const kwh = num(body.kwh);
  const args: Data = { p_charger: id };
  if (source === "wallet") Object.assign(args, { p_method: body.from_owner ? "family" : "wallet", p_kwh: kwh });
  // on the site's list: billed once a month, or free kWh; the database says which
  else if (source === "access") Object.assign(args, { p_method: (await quote(id))?.monthly_bill ? "monthly_bill" : "free", p_kwh: kwh });
  else if (source === "free") Object.assign(args, { p_method: "free", p_kwh: kwh });
  else {
    const test = testPaid.get(id);
    if (test && test.id === body.payment) Object.assign(args, { p_method: "upi", p_amount: test.amount });
    else {
      const paid = await unusedPayment(id, null);
      if (!paid || paid.id !== body.payment) return no("The payment is not complete yet.");
      Object.assign(args, { p_method: paid.method, p_payment: paid.id });
    }
  }
  const { error } = await server().rpc("start_charge", args);
  if (error) return no(said(error, "The charger did not answer."));
  if (source === "paid") testPaid.delete(id);
  return ok({ queued: false });
}

async function stop(body: Data): Promise<Res> {
  const u = await me();
  if (!u) return OUT();
  const run = (await myOpen(u.id)).find((s) => s.charger_id === body.equipment);
  if (!run) return ok({});
  const { error } = await server().rpc("stop_charge", { p_session: run.id });
  return error ? no(said(error, "It could not be stopped right now. Try again, or stop it at the charger.")) : ok({});
}

// ---- what was charged and paid --------------------------------------------------------------------------------------------------------------------

/** The database's stop reasons in the words the live map knows (it reads the charger's own OCPP words). */
// our database's stop reasons, in the words the app's charge list reads (OCPP's where there is one)
const STOPPED: Record<string, string> = {
  driver: "Remote",
  full: "full",
  paid_used: "paid",
  limit: "limit",
  booking: "booking",
  power: "PowerLoss",
  fault: "EmergencyStop",
  unplugged: "EVDisconnected",
  no_start: "nostart",
};

async function history(): Promise<Res> {
  const u = await me();
  if (!u) return OUT();
  const db = server();
  const [{ data: s }, { data: p }, { data: me1 }] = await Promise.all([
    db.from("sessions").select("*, chargers(name, code, sites(name, seller_name, seller_gstin)), vehicles(brand, model, plate)").eq("user_id", u.id).order("created_at", { ascending: false }).limit(200),
    db.from("payments").select("*").eq("user_id", u.id).order("created_at", { ascending: false }).limit(200),
    db.from("profiles").select("phone").eq("id", u.id).maybeSingle(),
  ]);
  const sessions = s ?? [];
  const charges: WireCharge[] = sessions
    .filter((x) => x.status !== "failed" || x.ended_at)
    .map((x) => {
      const src = sourceOf(x);
      return {
        id: x.id,
        equipment_id: x.charger_id,
        charger: x.chargers?.name ?? null,
        site: x.chargers?.sites?.name ?? "WayTara charger",
        started_at: x.started_at ?? x.created_at,
        ended_at: x.ended_at,
        status: x.status,
        stop_reason: x.stop_reason ? (STOPPED[x.stop_reason] ?? x.stop_reason) : null,
        kwh: num(x.kwh),
        source: src,
        payment_id: x.payment_id,
        amount_used: num(x.cost),
        billing: x.pay_method === "monthly_bill" ? "statement" : src === "access" ? "free" : null,
        statement_price: num(x.price_per_kwh),
        wallet_price: num(x.price_per_kwh),
        amount_held: num(x.prepaid),
        kwh_held: num(x.target_kwh),
        on_account_of: null,
        gst_pct: num(x.gst_rate),
        gst_amount: num(x.gst_amount),
        gstin: x.chargers?.sites?.seller_gstin ?? null,
        seller_name: x.chargers?.sites?.seller_name ?? null,
        receipt_no: x.receipt_no ?? null,
        list_price: num(x.list_price),
        offer_amount: num(x.offer_amount),
        soc: num(x.soc),
        connection_lost: !!x.connection_lost,
        car_name: x.vehicles ? [x.vehicles.brand, x.vehicles.model].filter(Boolean).join(" ") || null : null,
        plate: x.vehicles?.plate ?? null,
        charger_code: x.chargers?.code ?? null,
        connector_no: num(x.connector_no),
      };
    });
  const payments: WirePayment[] = (p ?? [])
    .filter((x) => x.purpose === "charge" || x.purpose === "topup")
    .map((x) => {
      const se = sessions.find((y) => y.id === x.session_id);
      return {
        id: x.id,
        kind: x.purpose,
        site: se?.chargers?.sites?.name ?? null,
        charger: se?.chargers?.name ?? null,
        created_at: x.created_at,
        status: x.status,
        is_test: x.is_test,
        price_per_kwh: num(se?.price_per_kwh),
        kwh_bought: num(se?.target_kwh),
        amount: Number(x.amount),
        payment_method: x.method,
        paid_at: x.paid_at,
        kwh_delivered: num(se?.kwh),
        amount_used: num(se?.cost),
        refund_amount: num(se?.refund_amount),
        refund_status: num(se?.refund_amount) ? "SUCCESS" : null,
      };
    });
  const h: WireHistory = { phone: me1?.phone ?? "", charges, payments };
  return ok(h);
}

async function profile(body?: Data): Promise<Res> {
  const u = await me();
  if (!u) return OUT();
  const db = server();
  if (body) {
    const set: Data = {};
    if ("name" in body) set.name = String(body.name ?? "").trim() || null;
    if ("email" in body) set.email = String(body.email ?? "").trim() || null;
    if ("my_daily_kwh" in body) Object.assign(set, { limit_day: num(body.my_daily_kwh), limit_week: num(body.my_weekly_kwh), limit_month: num(body.my_monthly_kwh) });
    const { error } = await db.from("profiles").update(set).eq("id", u.id);
    return error ? no(said(error, "That could not be saved. Try again.")) : ok({});
  }
  const now = new Date(Date.now() + 330 * 60_000);
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 330 * 60_000;
  const week = day - ((now.getUTCDay() + 6) % 7) * 86_400_000;
  const month = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 330 * 60_000;
  const [{ data: p }, wallet, { data: s }] = await Promise.all([
    db.from("profiles").select("*").eq("id", u.id).maybeSingle(),
    walletOf(),
    db.from("sessions").select("kwh, created_at").eq("user_id", u.id).gte("created_at", new Date(Math.min(week, month)).toISOString()),
  ]);
  if (!p) return OUT();
  const sum = (from: number) => (s ?? []).filter((x) => Date.parse(x.created_at) >= from).reduce((a, x) => a + (num(x.kwh) ?? 0), 0);
  const w: WireProfile = {
    driver: { phone: p.phone ?? "", name: p.name, email: p.email, postpaid_on: false, postpaid_limit: 0 },
    limits: { daily_kwh: num(p.limit_day), weekly_kwh: num(p.limit_week), monthly_kwh: num(p.limit_month) },
    used: { today: sum(day), week: sum(week), month: sum(month) },
    mandate: autoRow,
    collections: [],
    wallet,
  };
  return ok(w);
}

const KIND: Record<string, WireEntry["kind"]> = { topup: "topup", autopay: "topup", charge: "charge", refund: "adjust", withdrawal: "withdraw", cashback: "cashback", adjustment: "adjust" };
async function walletEntries(body?: Data): Promise<Res> {
  const u = await me();
  if (!u) return OUT();
  if (body && "withdraw" in body) {
    const { error } = await server().rpc("withdraw", { p_amount: num(body.withdraw) });
    return error ? no(said(error, "The money could not be taken out. Try again.")) : ok({});
  }
  const { data } = await server()
    .from("wallet_entries")
    .select("id, kind, amount, note, created_at, session_id, sessions(chargers(sites(name))), payments(method, is_test, gateway_order_id, utr, status)")
    .eq("user_id", u.id)
    .order("created_at", { ascending: false })
    .limit(200);
  const entries: WireEntry[] = (data ?? []).map((e: Row) => ({
    id: String(e.id),
    kind: KIND[e.kind] ?? "adjust",
    amount: Number(e.amount),
    is_test: e.payments?.is_test === true,
    note: e.kind === "refund" ? "Back from a charge" : (e.note ?? null),
    created_at: e.created_at,
    by_phone: null,
    payment_method: e.payments?.method ?? null,
    site: e.sessions?.chargers?.sites?.name ?? null,
    raw: e.kind,
    order_id: e.payments?.gateway_order_id ?? null,
    utr: e.payments?.utr ?? null,
    pay_status: e.payments?.status ?? null,
    session_id: e.session_id ?? null,
  }));
  return ok({ entries });
}

// ---- "Notify me": told when a charger in use or under maintenance can be used again ---------------------------------------------------------

async function watches(body?: Data): Promise<Res> {
  if (!(await me())) return OUT();
  if (body?.charger) {
    const { error } = await server().rpc("watch_charger", { p_charger: String(body.charger), p_on: body.on !== false });
    if (error) return no(said(error, "The alert was not set. Try again."));
  }
  const { data } = await server().rpc("my_watches");
  return ok({ chargers: ((data as Row[] | null) ?? []).map((r) => (typeof r === "string" ? r : (r.my_watches ?? r.charger_id))) });
}

// ---- reviews, bookings, cars, family, reports -------------------------------------------------------------------------------------------------------

async function reviews(params: URLSearchParams, body?: Data): Promise<Res> {
  const site = params.get("site");
  if (site) {
    const { data } = await server().rpc("site_reviews", { p_site: site });
    return ok({ reviews: ((data as Row[]) ?? []).map((r) => ({ name: r.name, stars: r.stars, at: r.created_at, text: r.text ?? "", reply: r.reply })) });
  }
  const u = await me();
  if (!u) return OUT();
  if (body?.charger) {
    const { error } = await server().rpc("add_site_review", { p_charger: body.charger, p_stars: num(body.stars), p_text: String(body.text ?? "").trim() || null });
    return error ? no(said(error, "Your review was not saved.")) : ok({});
  }
  if (body) {
    const { error } = await server().rpc("add_review", { p_session: body.session, p_stars: num(body.stars), p_text: String(body.text ?? "").trim() || null });
    return error ? no(said(error, "Your rating was not saved.")) : ok({});
  }
  const { data } = await server().from("reviews").select("session_id, stars, text").eq("user_id", u.id);
  return ok({ reviews: data ?? [] });
}

const BOOKING_STATE: Record<string, WireBooking["state"]> = { booked: "booked", started: "used", done: "used", missed: "missed", cancelled: "cancelled" };
async function myBookings(uid: string): Promise<WireBooking[]> {
  const { data } = await server()
    .from("bookings")
    .select("id, charger_id, connector_no, vehicle_id, starts_at, ends_at, status, created_at, cancelled_by, cancel_reason, session_id, chargers(name, sites(name)), vehicles(brand, model, variant, plate), session:sessions!bookings_session_fk(kwh)")
    .eq("user_id", uid)
    .eq("kind", "driver")
    .order("starts_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((b: Row) => ({
    id: b.id,
    equipment_id: b.charger_id,
    charger: b.chargers?.name ?? null,
    site: b.chargers?.sites?.name ?? "",
    vehicle_id: b.vehicle_id,
    car: b.vehicles ? [b.vehicles.brand, b.vehicles.model, b.vehicles.variant].filter(Boolean).join(" ") : null,
    start_at: b.starts_at,
    end_at: b.ends_at,
    state: BOOKING_STATE[b.status] ?? "booked",
    booked_at: b.created_at ?? null,
    connector_no: b.connector_no ?? null,
    plate: b.vehicles?.plate ?? null,
    why: b.status !== "cancelled" ? null : b.cancel_reason === "moved" ? "moved" : b.cancelled_by === uid ? "you" : "site",
    session_id: b.session_id ?? null,
    kwh: b.session?.kwh == null ? null : Number(b.session.kwh),
  }));
}
async function bookings(params: URLSearchParams, body?: Data): Promise<Res> {
  const u = await me();
  if (!u) return OUT();
  const at = params.get("equipment");
  if (at) return ok({ taken: (await takenAt(at)).map((t) => ({ from: t.starts_at, to: t.ends_at, mine: t.mine })) });
  const db = server();
  if (body && "cancel" in body) {
    const { error } = await db.rpc("cancel_booking", { p_booking: body.cancel });
    return error ? no(said(error, "The booking could not be cancelled. Try again.")) : ok({ bookings: await myBookings(u.id) });
  }
  if (body) {
    if (body.move) {
      const { error } = await db.rpc("cancel_booking", { p_booking: body.move, p_reason: "moved" });
      if (error) return no(said(error, "The booking could not be moved. Try again."));
    }
    const { data, error } = await db.rpc("book", { p_charger: body.equipment, p_starts: body.start, p_minutes: num(body.minutes), p_vehicle: body.car ?? null });
    if (error) return no(said(error, "This time could not be booked. Try another one."), 409, body.move ? { lost: true } : {});
    return ok({ id: data, bookings: await myBookings(u.id) });
  }
  return ok({ bookings: await myBookings(u.id) });
}

async function myCars(uid: string): Promise<WireCar[]> {
  const { data } = await server().from("vehicles").select("id, brand, model, variant, battery_kwh, plate").eq("user_id", uid).order("created_at");
  return (data ?? []).map((v: Row) => ({ id: v.id, name: [v.brand, v.model, v.variant].filter(Boolean).join(" "), battery_kwh: num(v.battery_kwh), plate: v.plate ?? null }));
}
async function cars(body?: Data): Promise<Res> {
  const u = await me();
  if (!u) return OUT();
  const db = server();
  if (body && "remove" in body) {
    const { error } = await db.from("vehicles").delete().eq("id", body.remove).eq("user_id", u.id);
    if (error) return no(said(error, "The car could not be removed. Try again."));
  } else if (body && "plate" in body && body.id) {
    const plate = typeof body.plate === "string" && /^[A-Z0-9 -]{4,13}$/.test(body.plate) ? body.plate : null;
    const { error } = await db.from("vehicles").update({ plate }).eq("id", body.id).eq("user_id", u.id);
    if (error) return no(said(error, "The number plate could not be saved. Try again."));
  } else if (body) {
    const [brand, ...rest] = String(body.name ?? "").trim().split(/\s+/);
    const plate = typeof body.plate === "string" && /^[A-Z0-9 -]{4,13}$/.test(body.plate) ? body.plate : null;
    const { error } = await db.from("vehicles").insert({ user_id: u.id, brand, model: rest.join(" ") || brand, battery_kwh: num(body.battery_kwh), plate });
    if (error) return no(said(error, "The car could not be saved. Try again."));
  }
  return ok({ cars: await myCars(u.id) });
}

const NO_USE = { left: null, extra_left: 0, in_hours: true, used_today: 0, used_week: 0, used_month: 0, extra_used: 0 };
async function familyOf(uid: string) {
  const { data } = await server().from("family_members").select("*").eq("active", true);
  const rows = data ?? [];
  const members: WireMember[] = rows
    .filter((m: Row) => m.owner_id === uid)
    .map((m: Row) => ({
      id: m.id,
      phone: m.phone,
      name: m.name,
      daily_kwh: num(m.day_kwh),
      weekly_kwh: num(m.week_kwh),
      monthly_kwh: num(m.month_kwh),
      hours_from: hhmm(m.hours_from),
      hours_to: hhmm(m.hours_to),
      carry_forward: m.carry === true,
      extra_kwh: num(m.extra_kwh) ?? 0,
      use: NO_USE,
    }));
  const of = rows.find((m: Row) => m.user_id === uid && m.owner_id !== uid);
  return { members, member_of: of ? { owner_phone: "", owner_name: null } : null };
}
async function family(body?: Data): Promise<Res> {
  const u = await me();
  if (!u) return OUT();
  const db = server();
  if (body && "remove" in body) {
    const { error } = await db.from("family_members").delete().eq("id", body.remove).eq("owner_id", u.id);
    if (error) return no(said(error));
  } else if (body && "extra" in body) {
    const { data: m } = await db.from("family_members").select("extra_kwh").eq("id", body.extra).eq("owner_id", u.id).maybeSingle();
    const { error } = await db.from("family_members").update({ extra_kwh: (num(m?.extra_kwh) ?? 0) + (num(body.kwh) ?? 0) }).eq("id", body.extra).eq("owner_id", u.id);
    if (error) return no(said(error));
  } else if (body && "leave" in body) {
    return no("Ask the person whose account it is to take you off it.");
  } else if (body) {
    const phone = plus91(body.phone);
    if (!phone) return no("That number does not look right.");
    const row = {
      owner_id: u.id,
      phone,
      name: String(body.name ?? "").trim() || null,
      day_kwh: num(body.daily_kwh),
      week_kwh: num(body.weekly_kwh),
      month_kwh: num(body.monthly_kwh),
      hours_from: minutes(body.hours_from),
      hours_to: minutes(body.hours_to),
      carry: body.carry_forward === true,
    };
    const { data: there } = await db.from("family_members").select("id").eq("owner_id", u.id).eq("phone", phone).maybeSingle();
    const { error } = there ? await db.from("family_members").update(row).eq("id", there.id) : await db.from("family_members").insert(row);
    if (error) return no(said(error, "That could not be saved. Try again."));
  }
  return ok(await familyOf(u.id));
}

const REPORT_STATE: Record<string, WireReport["state"]> = { open: "sent", answered: "answered", closed: "closed" };
/** Photos and PDFs from the phone into the private support store, under <driver>/<report>/; their paths. */
async function uploadFiles(uid: string, report: string, files: unknown): Promise<string[]> {
  const list = Array.isArray(files) ? (files as { uri: string; name: string; type: string }[]).slice(0, 5) : [];
  const out: string[] = [];
  for (const [i, f] of list.entries()) {
    const body = await (await fetch(f.uri)).arrayBuffer();
    const safe = (f.name || "file").replace(/[^\w.-]+/g, "_").slice(-60);
    const path = `${uid}/${report}/${Date.now()}-${i}-${safe}`;
    const { error } = await server().storage.from("report-files").upload(path, body, { contentType: f.type || "application/octet-stream", upsert: false });
    if (error) throw new Error(/size|large/i.test(error.message) ? "A file is too big. Send files of up to 10 MB." : /mime|type/i.test(error.message) ? "Send photos or PDF files only." : "A file could not be sent. Try again.");
    out.push(path);
  }
  return out;
}
/** A file's name as the driver picked it, without the time and number in front. */
const fileName = (path: string) => path.split("/").pop()!.replace(/^\d+-\d+-/, "");

async function myReports(uid: string): Promise<WireReport[]> {
  const { data } = await server()
    .from("reports")
    .select("id, no, problem, status, session_id, created_at, seen, rating, report_messages(author, text, files, created_at)")
    .eq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(50);
  // the files open through links that last an hour
  const paths = (data ?? []).flatMap((r: Row) => (r.report_messages ?? []).flatMap((m: Row) => (m.files ?? []) as string[]));
  const links = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await server().storage.from("report-files").createSignedUrls(paths, 3600);
    for (const x of signed ?? []) if (x.path && x.signedUrl) links.set(x.path, x.signedUrl);
  }
  return (data ?? []).map((r: Row) => ({
    id: r.id,
    no: Number(String(r.no ?? "").replace(/\D/g, "")) || 0,
    problem: r.problem === "broken" ? "broken" : r.problem,
    state: REPORT_STATE[r.status] ?? "sent",
    session_id: r.session_id,
    created_at: r.created_at,
    seen: r.seen !== false,
    messages: [...(r.report_messages ?? [])]
      .sort((a: Row, b: Row) => Date.parse(a.created_at) - Date.parse(b.created_at))
      .map((m: Row) => ({
        me: m.author === uid,
        text: m.text,
        at: m.created_at,
        files: ((m.files ?? []) as string[]).filter((p) => links.has(p)).map((p) => ({ url: links.get(p)!, name: fileName(p), image: !/\.pdf$/i.test(p) })),
      })),
    rating: r.rating ?? null,
  }));
}
async function reports(body?: Data): Promise<Res> {
  const u = await me();
  if (!u) return OUT();
  const db = server();
  let id: unknown = null;
  if (body && "rate" in body) {
    const { error } = await db.rpc("rate_report", { p_report: body.rate, p_stars: num(body.stars), p_text: String(body.text ?? "") });
    if (error) return no(said(error));
  } else if (body && "write" in body) {
    let files: string[] = [];
    try {
      files = await uploadFiles(u.id, String(body.write), body.files);
    } catch (e) {
      return no((e as Error).message);
    }
    const { error } = await db.rpc("report_reply", { p_report: body.write, p_text: String(body.text ?? ""), p_files: files });
    if (error) return no(said(error));
  } else if (body && "close" in body) {
    const { error } = await db.rpc("report_reply", { p_report: body.close, p_text: "Closed by the driver.", p_close: true });
    if (error) return no(said(error));
  } else if (body && "read" in body) {
    // the database marks it seen when it is answered and read on the site's side; nothing to do here yet
  } else if (body) {
    const r = await db.rpc("report_problem", { p_problem: body.problem, p_text: String(body.text ?? ""), p_charger: body.equipment ?? null, p_session: body.session ?? null });
    if (r.error) return no(said(r.error, "Your report could not be sent. Try again."));
    id = r.data;
    // photos go on a second message, once the chat exists (their folder is the chat's)
    if (Array.isArray(body.files) && body.files.length) {
      try {
        const files = await uploadFiles(u.id, String(id), body.files);
        await db.rpc("report_reply", { p_report: id, p_text: "", p_files: files });
      } catch {
        // the chat is made; the driver can send the files again in it
      }
    }
  }
  return ok({ id, reports: await myReports(u.id) });
}

// ---- the door -----------------------------------------------------------------------------------------------------------------------------------------

/** Answers a request the app would send to /api/c/<path>. */
/** The phone app's notifications: the phone's Expo address is kept for this person, or forgotten at sign-out. A browser's web push is not
 * on this server: asked for its key, there is none, and the page says notifications are not set up. */
async function push(b?: Data): Promise<Res> {
  const token = typeof b?.token === "string" ? b.token : "";
  if (!token) return ok({ key: null });
  if (b?.forget === true) {
    await server().rpc("forget_push", { p_token: token });
    return ok({});
  }
  const platform = b?.platform === "ios" ? "ios" : "android";
  const { error } = await server().rpc("register_push", { p_token: token, p_platform: platform });
  return error ? no(error.message) : ok({});
}

export async function answer(path: string, body?: unknown, method?: "DELETE"): Promise<Res> {
  const [name, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  const b = body === undefined ? undefined : ((body ?? {}) as Data);
  try {
    switch (name) {
      case "find":
        return await find(params);
      case "distance":
        return await distance(b);
      case "route":
        return await route(b);
      case "view":
        return await view(params.get("equipment"));
      case "here":
        return await here(b);
      case "private":
        return await privateOf(params);
      case "ask":
        return await ask(b);
      case "cancelask":
        return await cancelAsk(b);
      case "asks":
        return await myAsks();
      case "pay":
        return await pay(b ?? {});
      case "start":
        return await start(b ?? {});
      case "stop":
        return await stop(b ?? {});
      case "history":
        return await history();
      case "profile":
        return await profile(b);
      case "wallet":
        return await walletEntries(b);
      case "reviews":
        return await reviews(params, b);
      case "watch":
        return await watches(b);
      case "bookings":
        return await bookings(params, b);
      case "cars":
        return await cars(b);
      case "family":
        return await family(b);
      case "reports":
        return await reports(b);
      case "sign-out":
        // the phone signs out only itself; the website keeps Supabase's default (everywhere)
        await server().auth.signOut(ON_PHONE ? { scope: "local" } : undefined);
        return ok({});
      case "push":
        return await push(b);
      case "topup":
        return await payments("order", { purpose: "topup", amount: num(b?.amount), back: b?.back });
      case "pay/upi":
        return await payments("upi", { payment_session_id: b?.payment_session_id, qr: b?.qr === true });
      case "pay/status":
        return await payments(`status?order=${encodeURIComponent(params.get("order") ?? "")}`);
      case "mandate": {
        // the amounts are kept now; the approval in a UPI app comes with Cashfree Subscriptions, so it stays "waiting" until then
        if (method === "DELETE") {
          const { error } = await server().rpc("stop_autopay");
          return error ? no(error.message) : ok({});
        }
        const { error } = await server().rpc("set_autopay", { p_below: num(b?.below), p_topup: num(b?.topup) });
        return error ? no(error.message) : ok({ subscription_id: null, apps: null, url: null });
      }
      default:
        return no(LATER, 404);
    }
  } catch {
    return no("WayTara cannot be reached. Check your internet and try again.", 0);
  }
}

/** The pieces that turn database rows into the app's answers, for the tests. */
export const forTests = { hhmm, minutes, openNow, availabilityOf, statusOf, discountOf, registeredOf, sourceOf, found, said };
