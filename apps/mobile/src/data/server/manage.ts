import * as React from "react";
import type { PostgrestError } from "@supabase/supabase-js";
import { PROBLEMS } from "../help";
import type { Band, Billing, Join, Kind, MBooking, MCharger, SiteInfo, Offer, Payment, Payout, Person, Persona, Report, Review, Role, Seat, Session, Site, Status, TeamMember, Unit } from "../manage";
import { say } from "@/ui/say";
import { server } from "./client";

// Charger management on WayTara's own Supabase: the same shapes the design screens use (see ../manage.ts), read from the database, and every change
// sent to the database's own actions. The database decides who may see and change what; this only shows it.

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const DAY = 86_400_000;
const IST = 330 * 60_000;
const OPEN = ["pending", "starting", "charging", "stopping"];

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const ms = (t: unknown) => (typeof t === "string" ? Date.parse(t) : NaN);
/** Midnight in India, as a time. */
const dayStart = (now: number) => Math.floor((now + IST) / DAY) * DAY - IST;
const monthStart = (now: number) => {
  const d = new Date(now + IST);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST;
};
/** "+919876543210" → "9876543210"; a hidden one keeps what is shown of it. */
const tenOf = (p: unknown) => {
  const s = String(p ?? "");
  return s.includes("•") ? `•••••${s.replace(/\D/g, "").slice(-5)}` : s.replace(/\D/g, "").slice(-10);
};
/** Days left, counting today as 0; null: no end. And back: the end of that day in India. */
const daysLeft = (t: unknown, now: number) => (t ? Math.max(0, Math.floor((ms(t) - dayStart(now)) / DAY)) : null);
const endOfDay = (days: number | null, now: number) => (days === null ? null : new Date(dayStart(now) + (days + 1) * DAY - 1000).toISOString());
const hoursOf = (from: unknown, to: unknown): [number, number] | null => (num(from) === null || num(to) === null ? null : [Number(from), Number(to)]);

/** A charger's peak and off-peak prices, in the order of the day. */
const bandsOf = (rows: unknown): Band[] =>
  ((rows as Row[] | null) ?? [])
    .map((b) => ({ days: b.days as Band["days"], hours: [Number(b.hours_from), Number(b.hours_to)] as [number, number], price: Number(b.price_per_kwh) }))
    .sort((a, b) => a.hours[0] - b.hours[0]);

const ROLE: Record<string, Role> = { owner: "owner", manager: "manager", operator: "operator", viewer: "viewer", unit_admin: "unit" };
const KIND: Record<string, Kind> = { mall: "mall", apartment: "apartment", hotel: "hotel", office: "office", it_park: "office" };
const UNIT_KIND: Record<Kind, string> = { mall: "store", apartment: "flat", hotel: "room", office: "team" };
const LABEL: Record<string, string> = { employee: "Employee", customer: "Customer", resident: "Resident", family: "Family", guest: "Guest", staff: "Staff", visitor: "Visitor" };
const PERSON_KIND = Object.fromEntries(Object.entries(LABEL).map(([k, v]) => [v, k]));
const BY: Record<string, Session["by"]> = { upi: "UPI", card: "UPI", netbanking: "UPI", wallet: "Wallet", autopay: "Wallet", family: "Wallet", free: "Free", monthly_bill: "Monthly bill" };
const PAID_BY: Record<string, Payment["by"]> = { upi: "UPI", netbanking: "UPI", card: "Card", wallet: "Wallet", autopay: "Wallet", family: "Wallet" };
const PROBLEM: Record<string, string> = Object.fromEntries(PROBLEMS.map((p) => [p.key, p.title]));

function statusOf(c: Row, running: boolean, booked: boolean): Status {
  if (c.down === "maintenance") return "maintenance";
  if (c.down === "broken" || c.status === "faulted") return "fault";
  if (running || ["charging", "suspended", "finishing"].includes(c.status)) return "charging";
  if (c.status === "offline" || c.status === "unavailable") return "offline";
  if (c.status === "reserved" || booked) return "booked";
  return "free";
}
function noteOf(c: Row, now: number): string | undefined {
  if (c.down) return c.down_note ?? c.back_text ?? (c.down === "maintenance" ? "Turned off for maintenance" : "Out of order");
  if (c.status === "faulted") return c.error_code ? `The charger reports ${c.error_code}` : "The charger reports a fault";
  if (c.status === "offline" && c.last_heard_at) {
    const m = Math.round((now - ms(c.last_heard_at)) / 60_000);
    return m < 60 ? `Last heard ${m} min ago` : m < 1440 ? `Last heard ${Math.round(m / 60)} h ago` : `Last heard ${Math.round(m / 1440)} days ago`;
  }
  return undefined;
}

function billingOf(e: Row): Billing {
  const v = num(e.price_value) ?? 0;
  if (e.price_rule === "usual") return { kind: "usual" };
  if (e.price_rule === "percent_off") return { kind: "discount", pct: v };
  if (e.price_rule === "own_price") return { kind: "price", price: v };
  if (e.price_rule === "monthly_bill") return { kind: "bill", price: v };
  return { kind: "free" };
}
const RULE: Record<Billing["kind"], string> = { free: "free", usual: "usual", discount: "percent_off", price: "own_price", bill: "monthly_bill" };
const ruleValue = (b: Billing) => (b.kind === "discount" ? b.pct : b.kind === "price" || b.kind === "bill" ? b.price : null);

const OFFER_KIND: Record<string, Offer["kind"]> = { percent_off: "pct", fixed_price: "price", free_kwh: "free" };
const OFFER_KIND_BACK: Record<Offer["kind"], string> = { pct: "percent_off", price: "fixed_price", free: "free_kwh" };
const BOOKING: Record<string, MBooking["state"]> = { booked: "coming", started: "started", done: "started", missed: "missed", cancelled: "cancelled" };

/** All the sites this person runs, as the screens want them. */
export async function loadSites(now = Date.now()): Promise<{ sites: Site[]; seats: Record<string, Seat>; asks: Map<string, string>; name: string } | null> {
  const db = server();
  const { data: auth } = await db.auth.getSession();
  if (!auth.session) return null;
  const { data: seatRows, error } = await db.rpc("my_seats");
  if (error) throw error;
  const seats: Record<string, Seat> = {};
  for (const s of (seatRows as Row[]) ?? []) seats[s.site_id] = { role: ROLE[s.role] ?? "viewer", chargers: s.chargers ?? null, unitId: s.unit_id ?? undefined };
  const ids = Object.keys(seats);
  const { data: me } = await db.from("profiles").select("name").eq("id", auth.session.user.id).maybeSingle();
  if (!ids.length) return { sites: [], seats, asks: new Map(), name: me?.name ?? "" };

  const month = new Date(monthStart(now)).toISOString();
  const [sites, chargers, units, people, offers, bookings, sessions, team, payouts, reports, settings, joins, reviews] = await Promise.all([
    db.from("sites").select("id, name, area, kind, seller_gstin, gst_rate, update_text, note, facilities, open_from, open_to, weekend_from, weekend_to").in("id", ids),
    db
      .from("chargers")
      .select("id, site_id, name, power_kw, price_per_kwh, status, is_public, booking_enabled, open_from, open_to, down, down_note, back_text, error_code, last_heard_at, connectors(type), price_bands(days, hours_from, hours_to, price_per_kwh)")
      .in("site_id", ids)
      .is("retired_at", null)
      .order("name"),
    db.from("units").select("id, site_id, kind, name, monthly_cap_kwh, unit_chargers(charger_id)").in("site_id", ids).eq("active", true).order("name"),
    db.from("site_people").select("*").in("site_id", ids).order("name"),
    db.from("offers").select("*").in("site_id", ids).order("created_at", { ascending: false }),
    db.from("site_bookings").select("*").in("site_id", ids).gte("ends_at", new Date(now - DAY).toISOString()).order("starts_at"),
    db.from("site_sessions").select("*").in("site_id", ids).or(`status.in.(${OPEN.join(",")}),started_at.gte.${month}`).order("started_at", { ascending: false }),
    db.from("site_team").select("*").in("site_id", ids),
    db.from("payouts").select("*").in("site_id", ids).order("period_to", { ascending: false }).limit(24),
    db.from("reports").select("id, problem, charger_id, status, created_at, report_messages(side, text, created_at)").order("created_at", { ascending: false }).limit(100),
    db.from("settings").select("platform_fee_pct, gateway_fee_pct").maybeSingle(),
    db.from("access_asks").select("id, site_id, name, phone, kwh, amount, note, created_at, chargers(name)").in("site_id", ids).eq("status", "pending").order("created_at"),
    Promise.all(ids.map(async (id) => [id, seats[id].role === "unit" ? [] : (((await db.rpc("team_reviews", { p_site: id })).data as Row[]) ?? [])] as const)),
  ]);
  const failed = [sites, chargers, units, people, offers, bookings, sessions].find((r) => r.error);
  if (failed?.error) throw failed.error;

  const today = dayStart(now);
  const feePct = (num(settings.data?.platform_fee_pct) ?? 0) + (num(settings.data?.gateway_fee_pct) ?? 0);
  const asks = new Map<string, string>();
  const reviewsBy = new Map(reviews);
  const out: Site[] = (sites.data ?? []).map((s: Row) => {
    const kind = KIND[s.kind] ?? "office";
    const mine = (chargers.data ?? []).filter((c: Row) => c.site_id === s.id);
    const ses = (sessions.data ?? []).filter((x: Row) => x.site_id === s.id);
    const books = (bookings.data ?? []).filter((b: Row) => b.site_id === s.id);
    const nameOf = (id: string) => mine.find((c: Row) => c.id === id)?.name ?? "A charger";

    const list: MCharger[] = mine.map((c: Row) => {
      const run = ses.find((x: Row) => x.charger_id === c.id && OPEN.includes(x.status));
      const booked = books.some((b: Row) => b.charger_id === c.id && b.status === "booked" && ms(b.starts_at) <= now + 30 * 60_000 && ms(b.ends_at) > now);
      const done = ses.filter((x: Row) => x.charger_id === c.id && x.status === "finished" && ms(x.started_at) >= today);
      return {
        id: c.id,
        name: c.name,
        kw: Number(c.power_kw),
        plug: (c.connectors ?? []).some((x: Row) => x.type === "ccs2") ? "CCS2" : "Type 2",
        price: num(c.price_per_kwh) ?? 0,
        status: statusOf(c, !!run, booked),
        public: c.is_public === true,
        booking: c.booking_enabled === true,
        hours: hoursOf(c.open_from, c.open_to),
        bands: bandsOf(c.price_bands),
        session: run
          ? { who: run.who ?? (run.by_team ? "Started by your team" : "A driver"), phone: tenOf(run.phone), car: run.car || "A car", start: ms(run.started_at) || now, kw: num(run.power_kw) ?? 0, by: BY[run.pay_method] ?? "UPI", staff: run.by_team === true }
          : undefined,
        note: noteOf(c, now),
        today: { kwh: done.reduce((a: number, x: Row) => a + (num(x.kwh) ?? 0), 0), money: done.reduce((a: number, x: Row) => a + (num(x.cost) ?? 0), 0), charges: done.length },
      };
    });

    const ppl: Person[] = (people.data ?? [])
      .filter((p: Row) => p.site_id === s.id)
      .map((p: Row) => {
        if (p.ask_id) asks.set(p.id, p.ask_id);
        return {
          id: p.id,
          name: p.name,
          phone: tenOf(p.phone),
          label: LABEL[p.kind] ?? "Guest",
          unitId: p.unit_id ?? null,
          chargers: p.all_chargers ? null : (p.chargers ?? []),
          billing: billingOf(p),
          day: num(p.day_kwh),
          month: num(p.month_kwh),
          until: daysLeft(p.valid_until, now),
          hours: hoursOf(p.hours_from, p.hours_to),
          after: p.after_limit === "stop" ? "stop" : "pay",
          paused: p.paused === true,
          used: { day: num(p.used_today) ?? 0, month: num(p.used_month) ?? 0 },
          asks: num(p.asks_kwh) ?? undefined,
        };
      });

    const teamRows = (team.data ?? []).filter((t: Row) => t.site_id === s.id);
    const unitList: Unit[] = (units.data ?? [])
      .filter((u: Row) => u.site_id === s.id)
      .map((u: Row) => {
        const admin = teamRows.find((t: Row) => t.role === "unit_admin" && t.unit_id === u.id && t.active);
        const used = ses.filter((x: Row) => x.unit_id === u.id && x.status === "finished").reduce((a: number, x: Row) => a + (num(x.kwh) ?? 0), 0);
        return {
          id: u.id,
          name: u.name,
          admin: { name: admin?.name ?? "", phone: admin ? tenOf(admin.phone) : "" },
          chargers: (u.unit_chargers ?? []).map((x: Row) => x.charger_id),
          month: num(u.monthly_cap_kwh),
          used: Math.round(used * 10) / 10,
        };
      });

    const offerList: Offer[] = (offers.data ?? [])
      .filter((o: Row) => o.site_id === s.id)
      .map((o: Row) => ({
        id: o.id,
        title: o.title,
        kind: OFFER_KIND[o.kind] ?? "pct",
        value: Number(o.value),
        who: o.audience === "unit" ? { unit: o.audience_unit_id } : o.audience === "kind" ? { label: LABEL[o.audience_kind] ?? "Guest" } : { all: true as const },
        days: o.days,
        hours: hoursOf(o.hours_from, o.hours_to),
        until: daysLeft(o.valid_until, now),
        cap: num(o.daily_cap_kwh),
        by: o.unit_id ?? null,
        on: o.active === true,
        used: ses.filter((x: Row) => x.offer_id === o.id).length,
      }));

    const monthDone = ses.filter((x: Row) => x.status === "finished");
    const money = monthDone.reduce((a: number, x: Row) => a + (num(x.cost) ?? 0), 0);
    return {
      id: s.id,
      name: s.name,
      area: s.area,
      kind,
      gst: s.seller_gstin ?? null,
      gstRate: num(s.gst_rate) ?? 18,
      info: {
        notice: s.update_text ?? null,
        note: s.note ?? null,
        facilities: (s.facilities as string[] | null) ?? [],
        hours: hoursOf(s.open_from, s.open_to),
        weekend: hoursOf(s.weekend_from, s.weekend_to),
      } satisfies SiteInfo,
      chargers: list,
      units: unitList,
      people: ppl,
      offers: offerList,
      bookings: books.map((b: Row) => ({
        id: b.id,
        charger: nameOf(b.charger_id),
        who: b.kind === "site_hold" ? "Kept by the site" : (b.who ?? "A driver"),
        car: b.car || "",
        at: ms(b.starts_at),
        minutes: Math.round((ms(b.ends_at) - ms(b.starts_at)) / 60_000),
        state: BOOKING[b.status] ?? "coming",
      })),
      payments: monthDone
        .filter((x: Row) => (num(x.cost) ?? 0) > 0 && PAID_BY[x.pay_method])
        .slice(0, 100)
        .map((x: Row): Payment => ({ id: x.id, at: ms(x.ended_at ?? x.started_at), who: x.who ?? "A driver", charger: nameOf(x.charger_id), kwh: num(x.kwh) ?? 0, amount: num(x.cost) ?? 0, refund: num(x.refund_amount) ?? 0, by: PAID_BY[x.pay_method] })),
      payouts: (payouts.data ?? [])
        .filter((p: Row) => p.site_id === s.id)
        .map((p: Row): Payout => ({ id: p.id, at: ms(p.paid_at ?? p.scheduled_for ?? p.period_to), amount: num(p.net) ?? 0, state: p.status === "paid" ? "paid" : "next" })),
      month: {
        kwh: Math.round(monthDone.reduce((a: number, x: Row) => a + (num(x.kwh) ?? 0), 0) * 10) / 10,
        money: Math.round(money),
        charges: monthDone.length,
        fee: Math.round((money * feePct) / 100),
        refunds: Math.round(monthDone.reduce((a: number, x: Row) => a + (num(x.refund_amount) ?? 0), 0)),
      },
      reviews: (reviewsBy.get(s.id) ?? []).filter((r) => !r.hidden).map((r): Review => ({ id: r.id, stars: r.stars, text: r.text ?? "", who: r.name, at: ms(r.created_at) })),
      reports: (reports.data ?? [])
        .filter((r: Row) => mine.some((c: Row) => c.id === r.charger_id))
        .map((r: Row): Report => {
          const answer = [...(r.report_messages ?? [])].filter((m: Row) => m.side !== "driver").sort((a: Row, b: Row) => ms(b.created_at) - ms(a.created_at))[0];
          return { id: r.id, problem: PROBLEM[r.problem] ?? "Something else", charger: nameOf(r.charger_id), at: ms(r.created_at), state: r.status === "open" ? "open" : "answered", answer: answer?.text };
        }),
      team: teamRows
        .filter((t: Row) => t.active)
        .map((t: Row): TeamMember => ({ id: t.id, name: t.name, phone: tenOf(t.phone), role: ROLE[t.role] ?? "viewer", chargers: t.all_chargers ? null : (t.chargers ?? []), unitId: t.unit_id ?? undefined })),
      joins: (joins.data ?? [])
        .filter((j: Row) => j.site_id === s.id)
        .map((j: Row): Join => ({ id: j.id, name: j.name, phone: tenOf(j.phone), charger: j.chargers?.name ?? "A charger", kwh: num(j.kwh) ?? 0, amount: num(j.amount), note: j.note ?? null, at: ms(j.created_at) })),
    };
  });
  out.sort((a, b) => a.name.localeCompare(b.name));
  return { sites: out, seats, asks, name: me?.name ?? "" };
}

/** What the database said, for the person: its own sentence, or a general one. */
const said = (e: PostgrestError | null) => (e?.code === "P0001" && e.message ? e.message : e?.code === "42501" ? "You cannot do that." : "That did not work. Please try again.");

type Loaded = NonNullable<Awaited<ReturnType<typeof loadSites>>>;

/** The management state on the server: loaded once, again after each change, and every 15 seconds while open. */
export function useServerManage() {
  const [data, setData] = React.useState<Loaded | null | undefined>(undefined);
  const [failed, setFailed] = React.useState(false);
  const [siteId, setSiteId] = React.useState<string | null>(null);
  const load = React.useCallback(async () => {
    try {
      setData(await loadSites());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  React.useEffect(() => {
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);

  /** Runs an action, says what went wrong, and reads everything again. */
  const act = (run: () => PromiseLike<{ error: PostgrestError | null }>, then?: () => void) => {
    void (async () => {
      const { error } = await run();
      if (error) say("That did not work", said(error));
      else then?.();
      await load();
    })();
  };

  const sites = data?.sites ?? [];
  const site = sites.find((s) => s.id === siteId) ?? sites[0];
  const seat: Seat | undefined = site ? data!.seats[site.id] : undefined;
  const persona: Persona = { id: "me", name: data?.name ?? "", text: "", seats: data?.seats ?? {} };
  const db = server();
  const isNew = <T extends { id: string }>(list: T[], id: string) => !list.some((x) => x.id === id);

  const m =
    site && seat
      ? {
          sites,
          site,
          seat,
          persona,
          personas: [] as Persona[],
          pickPersona: (_id: string) => {},
          pickSite: (id: string) => setSiteId(id),
          charger: (id: string) => site.chargers.find((c) => c.id === id) ?? null,
          setCharger: (id: string, patch: Partial<MCharger>) => {
            const p: Row = {};
            if (patch.price !== undefined) p.price_per_kwh = patch.price;
            if (patch.booking !== undefined) p.booking_enabled = patch.booking;
            if (patch.public !== undefined) p.is_public = patch.public;
            if (patch.hours !== undefined) Object.assign(p, { open_from: patch.hours?.[0] ?? null, open_to: patch.hours?.[1] ?? null });
            if (patch.status === "maintenance") Object.assign(p, { down: "maintenance", down_note: patch.note ?? "Turned off for maintenance", end_charge: true });
            else if (patch.status !== undefined) Object.assign(p, { down: null, down_note: null, back_text: null });
            act(
              () => db.rpc("set_charger", { p_charger: id, p }),
              patch.public ? () => say("Sent to WayTara", "WayTara checks the site's papers first. Then drivers find it on the map.") : undefined,
            );
          },
          stop: (id: string) =>
            act(async () => {
              const { data: run } = await db.from("site_sessions").select("id").eq("charger_id", id).in("status", OPEN).limit(1).maybeSingle();
              return run ? db.rpc("stop_charge", { p_session: run.id }) : { error: null };
            }),
          start: (id: string, _who: string) => act(() => db.rpc("team_start", { p_charger: id })),
          restart: (id: string) => act(() => db.rpc("restart_charger", { p_charger: id }), () => say("Restart sent", "The charger restarts in about a minute. If it stays off, WayTara is told.")),
          /** asks the charger to report its status, and says how long it took to answer */
          check: async (id: string) => {
            const { data: cmd, error } = await db.rpc("check_charger", { p_charger: id });
            if (error || !cmd) return say("That did not work", error ? said(error) : "Please try again.");
            for (let i = 0; i < 15; i++) {
              await new Promise((r) => setTimeout(r, 1000));
              const { data: row } = await db.from("charger_commands").select("status, result").eq("id", cmd as string).maybeSingle();
              if (row?.status === "done") return say("Charger answered", `${row.result ?? "It is connected"}. The connection to the charger is live.`);
              if (row?.status === "failed") return say("No answer from the charger", row.result === "Offline" ? "The charger is not connected right now." : (row.result ?? "Please try again."));
            }
            return say("No answer from the charger", "It did not answer within 15 seconds. Please try again.");
          },
          answerJoin: (id: string, allow: boolean, free = false) =>
            act(
              () => db.rpc("answer_ask", { p_ask: id, p_approve: allow, p_free: free }),
              allow ? () => say("Allowed", "The driver is told, and the charger now shows for their number for 7 days.") : undefined,
            ),
          savePerson: (p: Person) => {
            const old = site.people.find((x) => x.id === p.id);
            const ask = data?.asks.get(p.id);
            // "Give 10 kWh" or "Say no" on a request: the request is answered, not the person changed
            if (old?.asks && !p.asks && ask) {
              const give = (p.day ?? 0) - (old.day ?? 0);
              return act(() => db.rpc("answer_request", { p_request: ask, p_approve: give > 0, p_kwh: give > 0 ? give : null }));
            }
            act(() =>
              db.rpc("save_access_entry", {
                p_site: site.id,
                p_id: isNew(site.people, p.id) ? null : p.id,
                p_phone: p.phone.includes("•") ? null : `+91${p.phone}`,
                p_name: p.name,
                p_kind: PERSON_KIND[p.label] ?? "guest",
                p_unit: p.unitId,
                p_chargers: p.chargers,
                p_price_rule: RULE[p.billing.kind],
                p_price_value: ruleValue(p.billing),
                p_day_kwh: p.day,
                p_month_kwh: p.month,
                p_hours_from: p.hours?.[0] ?? null,
                p_hours_to: p.hours?.[1] ?? null,
                p_valid_until: endOfDay(p.until, Date.now()),
                p_after_limit: p.after === "stop" ? "stop" : "charger_price",
                p_paused: p.paused,
              }),
            );
          },
          removePerson: (id: string) => act(() => db.rpc("remove_access_entry", { p_id: id })),
          /** the site's notice, way in, amenities and hours; the screen waits for the answer */
          saveSiteInfo: async (info: SiteInfo): Promise<string | null> => {
            const { error } = await db.rpc("save_site_info", {
              p_site: site.id,
              p: {
                update_text: info.notice ?? "",
                note: info.note ?? "",
                facilities: info.facilities,
                open_from: info.hours?.[0] ?? null,
                open_to: info.hours?.[1] ?? null,
                weekend_from: info.weekend?.[0] ?? null,
                weekend_to: info.weekend?.[1] ?? null,
              },
            });
            if (error) return said(error);
            await load();
            return null;
          },
          /** registered for GST with this number (18 %), or not registered (null: no GST shown or collected) */
          saveSiteGst: async (gstin: string | null): Promise<string | null> => {
            const { error } = await db.rpc("set_site_gst", { p_site: site.id, p_gstin: gstin });
            if (error) return said(error);
            await load();
            return null;
          },
          setBands: async (id: string, bands: Band[]): Promise<string | null> => {
            const { error } = await db.rpc("set_price_bands", {
              p_charger: id,
              p_bands: bands.map((b) => ({ days: b.days, hours_from: b.hours[0], hours_to: b.hours[1], price_per_kwh: b.price })),
            });
            if (error) return said(error);
            await load();
            return null;
          },
          saveOffer: (o: Offer) =>
            act(() =>
              db.rpc("save_offer", {
                p_site: site.id,
                p_id: isNew(site.offers, o.id) ? null : o.id,
                p_title: o.title,
                p_kind: OFFER_KIND_BACK[o.kind],
                p_value: o.value,
                p_audience: "unit" in o.who ? "unit" : "label" in o.who ? "kind" : "everyone",
                p_audience_unit: "unit" in o.who ? o.who.unit : null,
                p_audience_kind: "label" in o.who ? (PERSON_KIND[o.who.label] ?? "guest") : null,
                p_days: o.days,
                p_hours_from: o.hours?.[0] ?? null,
                p_hours_to: o.hours?.[1] ?? null,
                p_valid_until: endOfDay(o.until, Date.now()),
                p_daily_cap: o.cap,
                p_active: o.on,
              }),
            ),
          removeOffer: (id: string) => act(() => db.rpc("remove_offer", { p_id: id })),
          saveUnit: (u: Unit) => {
            const old = site.units.find((x) => x.id === u.id);
            const newAdmin = seat.role === "owner" && /^\d{10}$/.test(u.admin.phone) && (u.admin.phone !== old?.admin.phone || u.admin.name !== old?.admin.name);
            act(() =>
              db.rpc("save_unit", {
                p_site: site.id,
                p_id: old ? u.id : null,
                p_kind: UNIT_KIND[site.kind],
                p_name: u.name,
                p_chargers: u.chargers,
                p_cap: u.month,
                p_admin_phone: newAdmin ? `+91${u.admin.phone}` : null,
                p_admin_name: newAdmin ? u.admin.name || u.name : null,
              }),
            );
          },
          removeUnit: (id: string) => act(() => db.rpc("remove_unit", { p_id: id })),
          setBooking: (id: string, state: MBooking["state"]) => {
            if (state === "cancelled") act(() => db.rpc("cancel_booking", { p_booking: id, p_reason: "Cancelled by the site" }));
          },
          // the owner adds the team member directly; they sign in with this number and see only what they were given
          askTeam: (t: TeamMember) =>
            act(
              () => db.rpc("save_team_member", { p_site: site.id, p_id: null, p_phone: `+91${t.phone}`, p_name: t.name, p_role: t.role, p_unit: t.unitId ?? null, p_chargers: t.chargers, p_active: true }),
              () => say("Added", `${t.name} can sign in with this number and switch to management.`),
            ),
          reset: () => {
            void load();
          },
        }
      : null;
  return { loading: data === undefined && !failed, failed, signedOut: data === null, none: !!data && !data.sites.length, m, reload: load };
}

/** The pieces that turn database rows into the screens' shapes, for the tests. */
export const forTests = { statusOf, noteOf, billingOf, ruleValue, tenOf, daysLeft, endOfDay, dayStart, monthStart };
