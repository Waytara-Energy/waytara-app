import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WalletScreen } from "@/components/charge/app/wallet-screen";
import { driverProfile, driverToken, driverWallet } from "@/lib/charge/driver";

// The wallet (docs/CHARGE_APP_V5.md phase 5): balance and what it charges, add money, pay as you go (UPI AutoPay), take money out, and every
// transaction. ?order= after a payment page; ?mandate= after approving AutoPay.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Wallet" };

export default async function WalletPage({ searchParams }: { searchParams: Promise<{ order?: string; mandate?: string }> }) {
  const token = await driverToken();
  if (!token) redirect("/");
  const [w, p] = await Promise.all([driverWallet(token), driverProfile(token)]);
  if (!w || !p) redirect("/");
  const q = await searchParams;
  return <WalletScreen w={w} p={p} order={q.order ?? null} mandate={q.mandate ?? null} />;
}
