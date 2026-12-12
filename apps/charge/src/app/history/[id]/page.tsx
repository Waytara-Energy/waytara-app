import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { ChargeDetail } from "@/components/charge/app/charge-detail";
import { driverHistory, driverToken } from "@/lib/charge/driver";
import { isUuid } from "@/lib/hub";
import { publicOrigin } from "@/lib/public-origin";

// One charge in full as a receipt slip (docs/CHARGE_APP_V5.md phase 8), with its payment record, a QR that opens it again, and the PDF.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Charge" };

export default async function ChargePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const token = await driverToken();
  const h = token ? await driverHistory(token) : null;
  if (!h) redirect("/");
  const c = h.charges.find((x) => x.id === id.toLowerCase());
  if (!c) notFound();
  // the slip's QR opens this receipt again (for the driver, signed in)
  const qr = await QRCode.toString(`${publicOrigin(await headers())}/history/${c.id}`, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#065f46", light: "#ffffff" } });
  return <ChargeDetail c={c} h={h} qr={qr} />;
}
