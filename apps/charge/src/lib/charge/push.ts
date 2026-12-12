import "server-only";
import webpush from "web-push";
import { driverDb } from "./driver";

// Notifications to drivers' phones (Web Push; docs/CHARGE_APP_V5.md phase 10): a charge started, every 20 %, how it ended, the wallet
// running low. All notices of one charge share a tag (each replaces the one before), and while it runs they carry a Stop button. The database
// queues them (charge_driver_notices); the settle job sends them here. VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT are the
// server's settings (the same pair as the main site may be used); without them nothing is sent.

export const pushPublicKey = () => process.env.VAPID_PUBLIC_KEY?.trim() || null;
const configured = () => Boolean(pushPublicKey() && process.env.VAPID_PRIVATE_KEY?.trim());

interface Due {
  id: string;
  title: string;
  body: string;
  url: string;
  kind: string;
  tag: string;
  /** the charger to stop from the notification (only while the charge runs) */
  stop: string | null;
  to: { endpoint: string; p256dh: string; auth: string }[];
}

export async function sendNotices(): Promise<{ sent: number; failed: number }> {
  if (!configured()) return { sent: 0, failed: 0 };
  webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || "mailto:support@waytaraenergy.com", pushPublicKey()!, process.env.VAPID_PRIVATE_KEY!.trim());
  const db = driverDb();
  const { data } = await db.rpc("charge_notices_due");
  let sent = 0;
  let failed = 0;
  for (const n of (data ?? []) as unknown as Due[]) {
    const gone: string[] = [];
    let ok = false;
    for (const s of n.to) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: n.tag, kind: n.kind, stop: n.stop }), { TTL: n.stop ? 15 * 60 : 6 * 3600, urgency: n.kind === "finished" || n.stop ? "high" : "normal" });
        ok = true;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(s.endpoint);
      }
    }
    await db.rpc("charge_notice_sent", { p_id: n.id, p_ok: ok || n.to.length === 0, p_gone: gone.length ? gone : null });
    if (ok) sent++;
    else failed++;
  }
  return { sent, failed };
}
