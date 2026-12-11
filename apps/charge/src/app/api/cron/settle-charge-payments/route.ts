import { NextRequest, NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/cron-auth";
import { settleDuePayments } from "@/lib/charge/settle";

// Paid charges that ended (or never started): the site's share is split to its account and the rest refunded. Called every minute by the
// database's job 'settle-charge-payments' (waytara.invoke_cron_route).
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req, "settle-charge-payments")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await settleDuePayments());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
