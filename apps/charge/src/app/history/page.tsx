import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HistoryScreen } from "@/components/charge/app/history-screen";
import { driverAccount, driverHistory, driverToken } from "@/lib/charge/driver";

// Every charge with what it cost (the totals on top), and payments that did not become a charge. The home's history button opens it.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My charges" };

export default async function HistoryPage() {
  const token = await driverToken();
  const [h, a] = token ? await Promise.all([driverHistory(token), driverAccount(token)]) : [null, null];
  if (!h) redirect("/");
  return <HistoryScreen h={h} totals={a?.totals ?? null} />;
}
