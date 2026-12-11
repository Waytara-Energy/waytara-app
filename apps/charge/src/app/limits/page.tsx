import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LimitsScreen } from "@/components/charge/app/limits-screen";
import { driverAccount, driverToken } from "@/lib/charge/driver";
import { isUuid } from "@/lib/hub";

// Limits and balance: registered allowances as bars, kWh bought ahead per site (add, refund unused), the family's shared allowance and balance.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Limits" };

export default async function LimitsPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const token = await driverToken();
  const recent = decodeURIComponent((await cookies()).get("wt_recent_sites")?.value ?? "")
    .split(".")
    .filter(isUuid);
  const account = token ? await driverAccount(token, recent) : null;
  if (!account) redirect("/");
  const { order } = await searchParams;
  return <LimitsScreen account={account} order={order && /^WTB[0-9A-Z]{10,40}$/.test(order) ? order : null} />;
}
