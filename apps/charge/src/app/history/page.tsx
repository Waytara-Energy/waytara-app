import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HistoryScreen } from "@/components/charge/app/history-screen";
import { driverHistory, driverToken } from "@/lib/charge/driver";

// Every charge with what it cost, and payments that did not become a charge.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My charges" };

export default async function HistoryPage() {
  const token = await driverToken();
  const h = token ? await driverHistory(token) : null;
  if (!h) redirect("/");
  return <HistoryScreen h={h} />;
}
