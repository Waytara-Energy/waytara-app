import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChargerApp } from "@/components/charge/driver/charger-app";
import { driverDb } from "@/lib/charge/driver";
import { isUuid } from "@/lib/hub";

// The QR on a charger leads here. The driver signs in once with their phone (OTP) and then sees what they may use at this charger.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Charger" };

export default async function ChargerPage({ params, searchParams }: { params: Promise<{ equipment: string }>; searchParams: Promise<{ order?: string }> }) {
  const { equipment } = await params;
  const { order } = await searchParams;
  if (!isUuid(equipment)) notFound();
  const id = equipment.toLowerCase();
  const db = driverDb();
  const { data: e } = await db
    .from("equipment")
    .select("id, label, site_id, site:sites!inner(name), device_type:equipment_inventory!inner(category, name)")
    .eq("id", id)
    .eq("device_type.category", "ev_charger")
    .is("customer_hidden_at", null)
    .maybeSingle();
  if (!e) notFound();
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? (x[0] ?? null) : x);
  const site = one(e.site) as { name?: string } | null;
  const model = (one(e.device_type) as { name?: string | null } | null)?.name?.trim();
  return (
    <ChargerApp
      equipment={id}
      label={e.label?.trim() || model || "EV Charger"}
      siteName={site?.name ?? "EV charging"}
      order={order && /^WTC[0-9A-Z]{10,40}$/.test(order) ? order : null}
    />
  );
}
