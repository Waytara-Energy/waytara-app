import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BoardScreen } from "@/components/charge/app/board-screen";
import { driverToken } from "@/lib/charge/driver";
import { siteBoard } from "@/lib/charge/board";
import { isUuid } from "@/lib/hub";

// The site's QR (one for the whole site) leads here: its chargers with their power, price and state; signed out, the phone sign-in sits below.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Chargers" };

export default async function SitePage({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  if (!isUuid(site)) notFound();
  const board = await siteBoard(site.toLowerCase(), await driverToken());
  if (!board || board.chargers.length === 0) notFound();
  return <BoardScreen key={board.driver?.id ?? "signed-out"} initial={board} />;
}
