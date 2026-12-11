import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LimitsScreen } from "@/components/charge/app/limits-screen";
import { driverAccount, driverToken } from "@/lib/charge/driver";

// Wallet and limits: the rupee wallet (add money, take out), registered allowances as bars, and the family one is in with one's own limits.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Limits" };

export default async function LimitsPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const token = await driverToken();
  const account = token ? await driverAccount(token) : null;
  if (!account) redirect("/");
  const { order } = await searchParams;
  return <LimitsScreen account={account} order={order && /^WTB[0-9A-Z]{10,40}$/.test(order) ? order : null} />;
}
