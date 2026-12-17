// Words and numbers for a charger and a charge as a driver sees them (the same rules as the main site's lib/ev-guest.ts).

import { holdsNow, takenText, type Taken } from "@waytara/charge/booking";
import { backText, DOWN_TEXT, type Down } from "@waytara/charge/status";

/** "6.8 kWh", "12 kWh", "0 kWh". */
export function kwhText(kwh: number | null | undefined): string {
  if (kwh === null || kwh === undefined || !Number.isFinite(kwh)) return "–";
  const v = Math.max(0, kwh);
  return `${v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100} kWh`.replace(/\.0 kWh$/, " kWh");
}

/** "45 min", "1 h 20 min". */
export function durationText(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

export type ChargerAvailability = "plugged" | "free" | "in_use" | "yours" | "offline";

/** Free, a car plugged in, in use, charging for this driver, or offline. `online`: the server's verdict for the charger's unit. `status`: the
 *  connector's last OCPP status. `open`: a charge is running there; `openIsMine`: it is this driver's. */
export function chargerAvailability(a: { online: boolean; status: string | null; open: boolean; openIsMine: boolean }): ChargerAvailability {
  if (a.open && a.openIsMine) return "yours";
  if (!a.online) return "offline";
  if (a.open || a.status === "Charging" || a.status === "SuspendedEV" || a.status === "SuspendedEVSE") return "in_use";
  if (a.status === "Faulted" || a.status === "Unavailable") return "offline";
  if (a.status === "Preparing" || a.status === "Finishing") return "plugged";
  return "free";
}

/** What the owner says about a charger: taken out of service (and when it should be back, ISO), and a short update. */
export interface OwnerStatus {
  down: Down | null;
  back: string | null;
  update: string | null;
  /** the next booked time there, or one the site keeps for itself */
  taken?: Taken | null;
}

/** Why a charger that is "offline" cannot be used: the owner's word when there is one. */
export const offText = (s: OwnerStatus | null | undefined) => (s?.down ? DOWN_TEXT[s.down] : s?.taken && holdsNow(s.taken, Date.now()) ? (s.taken.block ? "Reserved" : "Booked") : "Offline");
/** "Under maintenance · Back tomorrow, 10 am"; null when the owner did not take it out of service */
export const downLine = (s: OwnerStatus | null | undefined, now: number) => (s?.down ? [DOWN_TEXT[s.down], backText(s.back, now)].filter(Boolean).join(" · ") : null);
/** When it is back in service, or when it is taken: "Back tomorrow, 10 am", "Booked from 4 pm"; null when there is nothing to say. */
export const whenLine = (s: OwnerStatus | null | undefined, now: number) => (s?.down ? backText(s.back, now) : takenText(s?.taken, now));

export const AVAILABILITY_TEXT: Record<ChargerAvailability, string> = {
  plugged: "Car plugged in",
  free: "Available",
  in_use: "In use",
  yours: "Charging your car",
  offline: "Offline",
};
