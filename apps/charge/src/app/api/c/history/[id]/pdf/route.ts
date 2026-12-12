import { NextResponse } from "next/server";
import { isUuid } from "@/lib/hub";
import { driverHistory, driverToken } from "@/lib/charge/driver";
import { chargePdf } from "@/lib/charge/charge-pdf";

// One of the driver's charges as a PDF (their own charges only: read through their sign-in).
export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Pick a charge." }, { status: 400 });
  const token = await driverToken();
  const h = token ? await driverHistory(token) : null;
  if (!h) return NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
  const c = h.charges.find((x) => x.id === id.toLowerCase());
  if (!c) return NextResponse.json({ error: "This charge was not found." }, { status: 404 });
  const pdf = await chargePdf(c, h);
  const day = new Date(c.started_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="waytara-charge-${day}-${c.id.slice(0, 8)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
