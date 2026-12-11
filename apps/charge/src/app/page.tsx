import type { Metadata } from "next";
import { cookies } from "next/headers";
import { HomeScreen, SignedOutHome } from "@/components/charge/app/home-screen";
import { driverToken } from "@/lib/charge/driver";
import { driverBoards } from "@/lib/charge/board";
import { isUuid } from "@/lib/hub";

// The driver's home and what the home-screen app opens: sign in with a phone number, then this month at a glance and their chargers.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "WayTara Charge" } };

export default async function ChargeHome() {
  const token = await driverToken();
  const recent = decodeURIComponent((await cookies()).get("wt_recent_sites")?.value ?? "")
    .split(".")
    .filter(isUuid);
  const d = token ? await driverBoards(token, recent) : null;
  if (!d) return <SignedOutHome />;
  return <HomeScreen phone={d.phone} boards={d.boards} history={d.history} />;
}
