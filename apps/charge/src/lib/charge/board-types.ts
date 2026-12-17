import type { ChargerAvailability, OwnerStatus } from "@/lib/ev";

// The driver app's charger board, shared by the server (lib/charge/board.ts) and the screens.

export interface BoardCharger {
  id: string;
  label: string;
  /** the charger's rated power (kW), from its stock item */
  ratedKw: number | null;
  public: boolean;
  /** the charger's own price per kWh (a registered number may have its own: see `mine.price`) */
  price: number | null;
  freeKwhDay: number | null;
  availability: ChargerAvailability;
  /** what its owner says: out of service, a short update */
  status?: OwnerStatus | null;
  /** a charge running there: only what the time left needs, and whether it is this driver's */
  running: { startedAt: string; targetKwh: number | null; kwh: number; kw: number | null; mine: boolean; minutesLeft: number | null } | null;
  /** signed in: what this driver may use here (registered allowance, free kWh, paying) and their price */
  mine: { access: boolean; free: boolean; pay: boolean; price: number | null; wallet: number | null; family: boolean } | null;
}

export interface SiteBoard {
  siteId: string;
  siteName: string;
  paymentsOn: boolean;
  testMode: boolean;
  driver: { id: string; phone: string } | null;
  chargers: BoardCharger[];
}

/**
 * Minutes until a running charge reaches its target: kWh still to go at the power it is drawing now, or, before the first reading, at 90 % of
 * the charger's rating. Null without a target (it runs until the car is full or the allowance ends) or without any power figure.
 */
export function minutesLeft(o: { targetKwh: number | null; kwh: number; kw: number | null; ratedKw: number | null; startedAt?: string; now?: number }): number | null {
  if (o.targetKwh === null || o.targetKwh <= 0) return null;
  const toGo = Math.max(0, o.targetKwh - o.kwh);
  if (toGo < 0.01) return 0;
  const kw = o.kw !== null && o.kw > 0.2 ? o.kw : o.ratedKw !== null && o.ratedKw > 0 ? o.ratedKw * 0.9 : null;
  if (kw === null) return null;
  return Math.max(1, Math.round((toGo / kw) * 60));
}

/** "45 min", "1 h 20 min", "3 h" */
export function minutesText(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} h` : `${h} h ${r} min`;
}

/** Short form for a round chip: "45m", "1h 20m", "3h" */
export function minutesChip(m: number): string {
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

/** "7.4 kW", "50 kW" */
export const kwText = (kw: number) => `${Number.isInteger(kw) ? kw : kw.toFixed(1)} kW`;
