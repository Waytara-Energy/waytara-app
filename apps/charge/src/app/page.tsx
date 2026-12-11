import type { Metadata } from "next";
import { cookies } from "next/headers";
import { HomeScreen } from "@/components/charge/app/home-screen";
import { driverAccount, driverToken } from "@/lib/charge/driver";
import { driverBoards } from "@/lib/charge/board";
import { isUuid } from "@/lib/hub";

// The driver's home and what the home-screen app opens: the map of chargers with the sheet (docs/CHARGE_APP_V5.md phase 2).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "WayTara Charge" } };

export default async function ChargeHome() {
  const token = await driverToken();
  const recent = decodeURIComponent((await cookies()).get("wt_recent_sites")?.value ?? "")
    .split(".")
    .filter(isUuid);
  const [d, a] = token ? await Promise.all([driverBoards(token, recent), driverAccount(token)]) : [null, null];
  return (
    <HomeScreen
      data={d ? { phone: d.phone, boards: d.boards, history: d.history, wallet: a?.wallet ?? null, totals: a?.totals ?? null, spent: a?.spent ?? null } : null}
    />
  );
}
