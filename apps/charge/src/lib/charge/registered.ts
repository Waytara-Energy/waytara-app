import { rupeeText } from "@waytara/charge/money";

// The chargers a driver's number is registered for (the site's whitelist), or their family owner's. A private one is listed for them only.

export interface Registered {
  /** through the owner of the family they are in */
  family: boolean;
  billing: "free" | "statement";
  daily_kwh: number | null;
  monthly_kwh: number | null;
  /** when the free kWh are used: it stops, or the driver pays */
  after_limit: "stop" | "pay";
}

type Priced = { price_now: number | null; registered?: Registered | null };

/** In place of the price: "Free for you", or null when the driver pays the price shown. */
export function registeredTitle(c: Priced): string | null {
  const r = c.registered;
  if (!r) return null;
  if (r.family) return "Family account";
  return r.billing === "free" ? "Free for you" : null;
}

/** What the registration gives: "20 kWh a day, 600 kWh a month free, then ₹15/kWh". */
export function registeredNote(c: Priced): string | null {
  const r = c.registered;
  if (!r) return null;
  if (r.family) return "Charges on your family owner's account";
  const limits = [r.daily_kwh !== null ? `${r.daily_kwh} kWh a day` : null, r.monthly_kwh !== null ? `${r.monthly_kwh} kWh a month` : null].filter(Boolean).join(", ");
  if (r.billing === "statement") return ["Billed monthly by the site", limits ? `up to ${limits}` : null].filter(Boolean).join(", ");
  if (!limits) return "Your number is registered here";
  return `${limits} free${r.after_limit === "pay" && c.price_now !== null ? `, then ${rupeeText(c.price_now)}/kWh` : ""}`;
}

interface AccessRow {
  site_id: string;
  phone: string;
  charger_ids: string[];
  billing: string;
  daily_kwh: number | string | null;
  monthly_kwh: number | string | null;
  after_limit: string;
}

const num = (v: number | string | null) => (v === null ? null : Number(v));

/** By charger: the driver's own registration, else the family owner's. */
export function registrations(rows: AccessRow[], phone: string): Map<string, Registered & { site_id: string }> {
  const out = new Map<string, Registered & { site_id: string }>();
  for (const a of [...rows].sort((x, y) => Number(y.phone === phone) - Number(x.phone === phone)))
    for (const id of a.charger_ids)
      if (!out.has(id))
        out.set(id, {
          site_id: a.site_id,
          family: a.phone !== phone,
          billing: a.billing === "statement" ? "statement" : "free",
          daily_kwh: num(a.daily_kwh),
          monthly_kwh: num(a.monthly_kwh),
          after_limit: a.after_limit === "pay" ? "pay" : "stop",
        });
  return out;
}
