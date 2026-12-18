import { NextRequest, NextResponse } from "next/server";
import { driverToken, findChargers } from "@/lib/charge/driver";
import { chargersNow } from "@/lib/hub";
import { createServiceRoleClient } from "@waytara/supabase/service-role";

// Chargers for the map and the search page (public ones signed out too, and the private ones a signed-in driver is registered for): nearest first when lat/lng are given, matching q (site, charger or address).
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const num = (k: string, min: number, max: number) => {
    const v = Number(sp.get(k));
    return sp.get(k) !== null && Number.isFinite(v) && v >= min && v <= max ? v : null;
  };
  const lat = num("lat", -90, 90);
  const lng = num("lng", -180, 180);
  const q = (sp.get("q") ?? "").trim().slice(0, 60) || null;
  const list = await findChargers(lat !== null && lng !== null ? lat : null, lat !== null && lng !== null ? lng : null, q, 100);
  if (!list) return NextResponse.json({ error: "Chargers could not be found right now." }, { status: 502 });
  // the state of the nearest ones (available, in use, out of service) for the map and the cards
  const ask = list.slice(0, 60).filter((c) => !c.availability);
  if (ask.length) {
    const now = await chargersNow(ask.map((c) => c.id), null, (await driverToken()) ?? null).catch(() => null);
    for (const c of ask) {
      c.availability = now?.get(c.id)?.availability;
      c.status = now?.get(c.id)?.status ?? null;
    }
  }
  // in use: when the charge running there should be done (kWh asked for, kWh so far, power now)
  const busy = list.filter((c) => c.free_in_min === undefined && (c.availability === "in_use" || c.busy)).slice(0, 15);
  if (busy.length) {
    const db = createServiceRoleClient();
    const { data: open } = await db
      .from("ev_sessions")
      .select("id, equipment_id, start_energy_kwh, target_kwh")
      .in("equipment_id", busy.map((c) => c.id))
      .is("ended_at", null)
      .eq("status", "active");
    const eta = new Map<string, number | null>();
    await Promise.all(
      (open ?? []).map(async (s) => {
        if (s.target_kwh === null) return;
        const { data: last } = await db.from("ev_session_samples").select("energy_kwh, power_kw").eq("session_id", s.id).order("ts", { ascending: false }).limit(1).maybeSingle();
        const done = last?.energy_kwh != null && s.start_energy_kwh != null ? Math.max(0, Number(last.energy_kwh) - Number(s.start_energy_kwh)) : 0;
        const kw = last?.power_kw != null ? Number(last.power_kw) : 0;
        const left = Number(s.target_kwh) - done;
        // rounded up to 5 minutes; nothing sensible (no power yet, many hours): unknown
        if (kw > 0.5 && left > 0) {
          const min = Math.ceil(((left / kw) * 60) / 5) * 5;
          if (min <= 600) eta.set(s.equipment_id as string, min);
        }
      }),
    );
    for (const c of busy) c.free_in_min = eta.get(c.id) ?? null;
  }
  // each site's power set-up (solar, battery, grid) for the cards
  const sites = [...new Set(list.filter((c) => c.power === undefined).map((c) => c.site_id))];
  if (sites.length) {
    const { data } = await createServiceRoleClient().from("sites").select("id, power_package").in("id", sites);
    const power = new Map((data ?? []).map((s) => [s.id as string, (s.power_package as string | null) ?? null]));
    for (const c of list) if (c.power === undefined) c.power = power.get(c.site_id) ?? null;
  }
  // which ones can be booked
  const open = list.filter((c) => c.bookable === undefined);
  if (open.length) {
    const { data } = await createServiceRoleClient().from("charge_chargers").select("equipment_id").eq("bookable", true).in("equipment_id", open.map((c) => c.id));
    const yes = new Set((data ?? []).map((c) => c.equipment_id));
    for (const c of open) c.bookable = yes.has(c.id);
  }
  return NextResponse.json({ chargers: list }, { headers: { "Cache-Control": "no-store" } });
}
