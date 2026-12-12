import { NextRequest, NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/cron-auth";
import { sendNotices } from "@/lib/charge/push";
import { settleDuePayments, settleWallets } from "@/lib/charge/settle";

// Paid charges that ended (or never started): the site's share is split to its account and the rest refunded. Wallet charges that ended are
// settled, sites are credited their share, and money taken out of wallets is refunded. Called every minute by the database's job
// 'settle-charge-payments' (waytara.invoke_charge_cron_route) while there is something to do.
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req, "settle-charge-payments")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const paid = await settleDuePayments();
    const wallets = await settleWallets();
    // notifications queued by the database (a charge finished, a wallet running low)
    const notices = await sendNotices().catch(() => ({ sent: 0, failed: 0 }));
    return NextResponse.json({ ...paid, wallets, notices });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
