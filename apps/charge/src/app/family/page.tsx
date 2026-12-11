import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FamilyScreen } from "@/components/charge/app/family-screen";
import { driverFamily, driverToken } from "@/lib/charge/driver";

// Family and friends: up to 3 numbers who charge on this driver's account, or, for a member, the family they are in.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Family and friends" };

export default async function FamilyPage() {
  const token = await driverToken();
  const f = token ? await driverFamily(token) : null;
  if (!f) redirect("/");
  return <FamilyScreen initial={f} />;
}
