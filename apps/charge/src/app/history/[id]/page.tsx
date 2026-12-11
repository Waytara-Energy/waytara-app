import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ChargeDetail } from "@/components/charge/app/charge-detail";
import { driverHistory, driverToken } from "@/lib/charge/driver";
import { isUuid } from "@/lib/hub";

// One charge in full, with its payment record and PDF.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Charge" };

export default async function ChargePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const token = await driverToken();
  const h = token ? await driverHistory(token) : null;
  if (!h) redirect("/");
  const c = h.charges.find((x) => x.id === id.toLowerCase());
  if (!c) notFound();
  return <ChargeDetail c={c} h={h} />;
}
