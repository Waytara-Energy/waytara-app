import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ProfileScreen } from "@/components/charge/app/profile-screen";
import { driverProfile, driverToken } from "@/lib/charge/driver";

// Settings and profile (docs/CHARGE_APP_V5.md phase 9).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const token = await driverToken();
  const p = token ? await driverProfile(token) : null;
  if (!p) redirect("/");
  return <ProfileScreen p={p} />;
}
