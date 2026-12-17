import "server-only";
import { createServiceRoleClient } from "@waytara/supabase/service-role";
import { holdsNow, type Taken } from "@waytara/charge/booking";
import { updateNow, type Down } from "@waytara/charge/status";
import { chargerAvailability, type ChargerAvailability, type OwnerStatus } from "./ev";

// The charger side on the server: whether each charger is free (database, service role) and a driver's start / stop passed on to the hub.
const GATEWAY_URL = process.env.GATEWAY_URL ?? process.env.NEXT_PUBLIC_GATEWAY_URL ?? "https://hub.waytaraenergy.com";

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const guestDb = () => createServiceRoleClient();

/** A site's chargers for its QR page before anyone signs in: names and whether each is free (no figures, nobody's name). */
export async function siteView(siteId: string): Promise<{ site_id: string; site_name: string; chargers: { id: string; label: string; availability: ChargerAvailability }[] } | null> {
  const { data } = await guestDb().rpc("ev_guest_site", { p_site: siteId });
  const s = data as { site_id: string; site_name: string; chargers: { id: string; label: string | null }[] } | null;
  if (!s) return null;
  const availability = await chargersNow(s.chargers.map((c) => c.id), null);
  return {
    site_id: s.site_id,
    site_name: s.site_name,
    chargers: s.chargers.map((c) => ({ id: c.id, label: c.label?.trim() || "Charger", availability: availability.get(c.id)?.availability ?? "offline" })),
  };
}

export interface ChargerNow {
  availability: ChargerAvailability;
  kw: number | null;
  /** the owner's word on it, when there is something to say */
  status: OwnerStatus | null;
}

/** Each charger's state for a guest: its unit's connection, the connector's last status, a charge running there (and the power of the guest's own), and what
 *  its owner says: out of service counts as offline, except for the driver whose charge still runs there. So does a time somebody else booked
 *  (`token`: the signed-in driver, whose own booking does not keep them out). */
export async function chargersNow(ids: string[], mine: string | null, token: string | null = null): Promise<Map<string, ChargerNow>> {
  const out = new Map<string, ChargerNow>();
  if (ids.length === 0) return out;
  const db = guestDb();
  const [statusRes, openRes, eventsRes, ownerRes, takenRes] = await Promise.all([
    db.from("equipment_status").select("equipment_id, status").in("equipment_id", ids),
    db.from("ev_sessions").select("id, equipment_id").in("equipment_id", ids).is("ended_at", null).eq("status", "active"),
    Promise.all(
      ids.map((id) =>
        db.from("ev_events").select("detail").eq("equipment_id", id).eq("kind", "status").order("ts", { ascending: false }).limit(1).maybeSingle(),
      ),
    ),
    db.from("charge_chargers").select("equipment_id, down, down_until, update_text, update_until").in("equipment_id", ids),
    db.rpc("charge_next_taken", { p_ids: ids, p_token: token ?? undefined }),
  ]);
  const owner = new Map((ownerRes.data ?? []).map((r) => [r.equipment_id, r]));
  const taken = (takenRes.data ?? {}) as unknown as Record<string, Taken | undefined>;
  const at = Date.now();
  const online = new Map((statusRes.data ?? []).map((r) => [r.equipment_id, r.status === "online"]));
  const open = new Map((openRes.data ?? []).map((r) => [r.equipment_id, r.id]));
  let mineKw: number | null = null;
  const mineSession = mine ? open.get(mine) : undefined;
  if (mineSession) {
    const { data } = await db.from("ev_session_samples").select("power_kw").eq("session_id", mineSession).order("ts", { ascending: false }).limit(1).maybeSingle();
    mineKw = typeof data?.power_kw === "number" ? data.power_kw : null;
  }
  ids.forEach((id, i) => {
    const detail = (eventsRes[i].data?.detail ?? null) as { status?: unknown } | null;
    const status = typeof detail?.status === "string" ? detail.status : null;
    // no verdict for a charger means its unit has not checked in through the status view: trust the connector status alone
    const isOnline = online.has(id) ? online.get(id)! : status !== null;
    const availability = chargerAvailability({ online: isOnline, status, open: open.has(id), openIsMine: id === mine });
    const o = owner.get(id);
    const down = (o?.down as Down | null | undefined) ?? null;
    const update = updateNow(o?.update_text, o?.update_until, at);
    const booked = taken[id] ?? null;
    const off = down ? availability !== "yours" : holdsNow(booked, at) && (availability === "free" || availability === "plugged");
    out.set(id, {
      availability: off ? "offline" : availability,
      kw: id === mine ? mineKw : null,
      status: down || update || booked ? { down, back: o?.down_until ?? null, update, taken: booked } : null,
    });
  });
  return out;
}

/** A guest's start or stop, passed on to the hub with the guest's token. */
export async function hubGuestCommand(equipment: string, action: "remote-start" | "remote-stop", token: string): Promise<{ ok: true; queued: boolean; targetKwh: number | null } | { ok: false; status: number; message: string }> {
  let res: Response;
  try {
    res = await fetch(`${GATEWAY_URL.replace(/\/+$/, "")}/v1/ev/${equipment}/guest/${action}`, {
      method: "POST",
      headers: { Authorization: `Guest ${token}`, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(40_000),
    });
  } catch {
    return { ok: false, status: 502, message: "The charging service could not be reached. Try again in a moment." };
  }
  let j: { status?: string; target_kwh?: number | null; error?: { message?: string } } = {};
  try {
    j = await res.json();
  } catch {
    /* no body */
  }
  if (res.ok) {
    if (j.status === "Queued") return { ok: true, queued: true, targetKwh: null };
    if (j.status && j.status !== "Accepted") return { ok: false, status: 409, message: `The charger did not accept it (${j.status}). Check the plug and try again.` };
    return { ok: true, queued: false, targetKwh: typeof j.target_kwh === "number" ? j.target_kwh : null };
  }
  const said = typeof j.error?.message === "string" && j.error.message.length < 200 ? j.error.message : null;
  if (res.status === 429) return { ok: false, status: 429, message: "Too many tries. Wait a minute and try again." };
  if (res.status === 504) return { ok: false, status: 504, message: "The charger did not answer. Check that it is on, then try again." };
  return { ok: false, status: res.status, message: said ?? "Something went wrong. Try again." };
}
