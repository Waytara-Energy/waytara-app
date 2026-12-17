import "server-only";
import { chargersNow } from "@/lib/hub";
import { driverDb, type ChargeHistory } from "./driver";
import { minutesLeft, type BoardCharger, type SiteBoard } from "./board-types";
import { isSampleSite, sampleBoard, sampleBoards, sampleChargerSite, sampleScenario, tokenScenario } from "./sample";

// A site's chargers for the driver app (docs/CHARGE_APP_V4.md): the database's charge_site_board (names, rated kW, price, what a signed-in
// driver may use, what a running charge needs for its time left) plus each charger's live state from its unit (Available / plugged / in use /
// offline). Read on the server for the first paint and again by /api/c/board while the page is open.

interface RawCharger {
  id: string;
  label: string;
  rated_kw: number | null;
  public: boolean;
  price_per_kwh: number | null;
  free_kwh_day: number | null;
  running: { started_at: string; target_kwh: number | null; kwh: number | null; kw: number | null; mine: boolean } | null;
  mine: { access: boolean; free: boolean; pay: boolean; price_per_kwh: number | null; wallet?: number | null; family?: boolean } | null;
}

interface RawBoard {
  site_id: string;
  site_name: string;
  payments_on: boolean;
  test_mode: boolean;
  driver: { id: string; phone: string } | null;
  chargers: RawCharger[];
}

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export async function siteBoard(siteId: string, token: string | null): Promise<SiteBoard | null> {
  if (isSampleSite(siteId) && (tokenScenario(token) || (await sampleScenario()))) return sampleBoard(siteId, token);
  const { data, error } = await driverDb().rpc("charge_site_board", { p_site: siteId, p_token: token ?? undefined });
  if (error || !data) return null;
  const b = data as unknown as RawBoard;
  const mineOpen = b.chargers.find((c) => c.running?.mine)?.id ?? null;
  const live = await chargersNow(
    b.chargers.map((c) => c.id),
    mineOpen,
    token,
  );
  const now = Date.now();
  const chargers: BoardCharger[] = b.chargers.map((c) => {
    const l = live.get(c.id);
    const r = c.running;
    const kw = num(r?.kw) ?? null;
    const rated = num(c.rated_kw);
    return {
      id: c.id,
      label: c.label,
      ratedKw: rated,
      public: c.public,
      price: num(c.price_per_kwh),
      freeKwhDay: num(c.free_kwh_day),
      availability: l?.availability ?? "offline",
      status: l?.status ?? null,
      running: r
        ? {
            startedAt: r.started_at,
            targetKwh: num(r.target_kwh),
            kwh: num(r.kwh) ?? 0,
            kw,
            mine: r.mine,
            minutesLeft: minutesLeft({ targetKwh: num(r.target_kwh), kwh: num(r.kwh) ?? 0, kw, ratedKw: rated, startedAt: r.started_at, now }),
          }
        : null,
      mine: c.mine ? { access: c.mine.access, free: c.mine.free, pay: c.mine.pay, price: num(c.mine.price_per_kwh), wallet: num(c.mine.wallet ?? null), family: c.mine.family === true } : null,
    };
  });
  return { siteId: b.site_id, siteName: b.site_name, paymentsOn: b.payments_on, testMode: b.test_mode, driver: b.driver, chargers };
}

/** The site a charger belongs to (only an EV charger customers can see). */
export async function chargerSite(equipment: string): Promise<string | null> {
  const sample = sampleChargerSite(equipment);
  if (sample && (await sampleScenario())) return sample;
  const { data } = await driverDb()
    .from("equipment")
    .select("site_id, device_type:equipment_inventory!inner(category)")
    .eq("id", equipment)
    .eq("device_type.category", "ev_charger")
    .is("customer_hidden_at", null)
    .maybeSingle();
  return data?.site_id ?? null;
}

/** The sites a signed-in driver uses (where they charged, newest first; sites they opened lately; where their number is registered), with boards. */
export async function driverBoards(token: string, recent: string[] = [], max = 4): Promise<{ phone: string; boards: SiteBoard[]; history: ChargeHistory } | null> {
  if (tokenScenario(token)) return sampleBoards(token, max);
  const db = driverDb();
  const { data, error } = await db.rpc("charge_history", { p_token: token });
  if (error || !data) return null;
  const history = data as unknown as ChargeHistory;
  const order: string[] = [];
  const equipment = [...new Set(history.charges.map((c) => c.equipment_id))];
  if (equipment.length) {
    const { data: eq } = await db.from("equipment").select("id, site_id").in("id", equipment);
    const siteOf = new Map((eq ?? []).map((e) => [e.id, e.site_id]));
    for (const id of equipment) {
      const s = siteOf.get(id);
      if (s && !order.includes(s)) order.push(s);
    }
  }
  for (const s of recent) if (!order.includes(s)) order.push(s);
  const { data: access } = await db.from("charge_access").select("site_id").eq("phone", history.phone);
  for (const a of access ?? []) if (!order.includes(a.site_id)) order.push(a.site_id);
  const boards = (await Promise.all(order.slice(0, max).map((s) => siteBoard(s, token)))).filter((b): b is SiteBoard => b !== null);
  return { phone: history.phone, boards, history };
}
