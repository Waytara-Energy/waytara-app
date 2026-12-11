import type { Metadata } from "next";
import { DriverHome } from "@/components/charge/driver/driver-home";

// The driver's home: sign in with a phone number, then their chargers, charges, payments and refunds.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "My charges · WayTara Charge" } };

export default function ChargeHome() {
  return <DriverHome />;
}
