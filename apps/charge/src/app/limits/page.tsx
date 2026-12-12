import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LimitsScreen } from "@/components/charge/app/limits-screen";
import { driverAccount, driverProfile, driverToken } from "@/lib/charge/driver";

// Limits (docs/CHARGE_APP_V5.md phase 6): the driver's own limits as bars with %, what happens when a limit ends, registered allowances and
// the family limits they charge within. Top-ups moved to /wallet (old ?order= links go there).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Limits" };

export default async function LimitsPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams;
  if (order && /^WTB[0-9A-Z]{10,40}$/.test(order)) redirect(`/wallet?order=${order}`);
  const token = await driverToken();
  const [account, profile] = token ? await Promise.all([driverAccount(token), driverProfile(token)]) : [null, null];
  if (!account || !profile) redirect("/");
  return <LimitsScreen account={account} profile={profile} />;
}
