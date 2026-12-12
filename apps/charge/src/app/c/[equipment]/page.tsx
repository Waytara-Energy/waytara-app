import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BoardScreen } from "@/components/charge/app/board-screen";
import { ChargeScreen } from "@/components/charge/app/charge-screen";
import { driverToken } from "@/lib/charge/driver";
import { chargerSite, siteBoard } from "@/lib/charge/board";
import { isUuid } from "@/lib/hub";

// The QR on a charger leads here. Signed out: the site's chargers with this one marked, and the phone sign-in below. Signed in: this charger
// (how much to charge, pay, start, the live charge).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Charger" };

export default async function ChargerPage({ params, searchParams }: { params: Promise<{ equipment: string }>; searchParams: Promise<{ order?: string }> }) {
  const { equipment } = await params;
  const { order } = await searchParams;
  if (!isUuid(equipment)) notFound();
  const id = equipment.toLowerCase();
  const site = await chargerSite(id);
  if (!site) notFound();
  const board = await siteBoard(site, await driverToken());
  const charger = board?.chargers.find((c) => c.id === id);
  if (!board || !charger) notFound();
  if (!board.driver) return <BoardScreen key="signed-out" initial={board} focus={id} />;
  return (
    <ChargeScreen
      key={board.driver.id}
      equipment={id}
      label={charger.label}
      ratedKw={charger.ratedKw}
      siteId={board.siteId}
      order={order && /^WTC[0-9A-Z]{10,40}$/.test(order) ? order : null}
    />
  );
}
