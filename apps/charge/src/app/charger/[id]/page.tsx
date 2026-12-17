import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChargerDetail } from "@/components/charge/app/charger-detail";
import { driverHistory, driverToken, findChargers, siteReviews } from "@/lib/charge/driver";
import { chargersNow, isUuid } from "@/lib/hub";

// A charger (public, or private and the driver is registered for it; else not found): where it is with the road from the driver, its price, offers and free kWh, the driver's own past charges
// there, and "Charge here" (the charge screen, /c/<id>).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Charger" };

export default async function ChargerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const token = await driverToken();
  const [all, h] = await Promise.all([findChargers(null, null, null, 500), token ? driverHistory(token) : null]);
  const c = all?.find((x) => x.id === id);
  if (!c) notFound();
  if (!c.availability) {
    const now = (await chargersNow([id], null, token).catch(() => null))?.get(id);
    c.availability = now?.availability;
    c.status = now?.status ?? null;
  }
  const mine = (h?.charges ?? []).filter((x) => x.equipment_id === id).slice(0, 5);
  return <ChargerDetail c={c} reviews={await siteReviews(c.site_id)} past={mine} payments={h?.payments ?? []} signedIn={!!token} />;
}
