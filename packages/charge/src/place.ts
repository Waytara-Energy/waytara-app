// What a charging site can say about itself, shared by the customer dashboard (the owner ticks them) and the charge app (drivers see them). Client-safe.
// The ids are also checked by the database (charge_site_info.facilities).

export const FACILITIES = [
  { id: "restroom", label: "Rest room" },
  { id: "cafe", label: "Cafe" },
  { id: "food", label: "Food" },
  { id: "drinking_water", label: "Drinking water" },
  { id: "rest_area", label: "Rest area" },
  { id: "wifi", label: "Wi-Fi" },
  { id: "parking", label: "Parking" },
  { id: "shop", label: "Shop" },
  { id: "air", label: "Air for tyres" },
  { id: "cctv", label: "CCTV" },
  { id: "security", label: "Security" },
  { id: "wheelchair", label: "Wheelchair access" },
  { id: "play_area", label: "Play area" },
  { id: "atm", label: "ATM" },
] as const;
export type FacilityId = (typeof FACILITIES)[number]["id"];

/** The known ones of a list, in the order above. */
export const facilitiesOf = (ids: readonly string[] | null | undefined) => FACILITIES.filter((f) => ids?.includes(f.id));

/** "09:30" -> "9:30 am" */
export function clockText(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

/** "9:30 am to 10 pm", or "Open all day" */
export const hoursText = (from: string | null, to: string | null) => (from && to ? `${clockText(from)} to ${clockText(to)}` : "Open all day");

/** Saturday and Sunday: as on other days, all day, hours of their own, or closed (charge_site_info.weekend). */
export type Weekend = "same" | "all_day" | "hours" | "closed";
export interface Hours {
  open_from: string | null;
  open_to: string | null;
  weekend?: Weekend | null;
  weekend_from?: string | null;
  weekend_to?: string | null;
}

/** "9 am to 10 pm, weekends 10 am to 6 pm", "Open all day, closed on weekends" */
export function weekText(h: Hours): string {
  const days = hoursText(h.open_from, h.open_to);
  if (h.weekend === "closed") return `${days}, closed on weekends`;
  const other = h.weekend === "all_day" ? hoursText(null, null) : h.weekend === "hours" ? hoursText(h.weekend_from ?? null, h.weekend_to ?? null) : days;
  return other === days ? days : `${days}, weekends ${other.replace(/^Open/, "open")}`;
}

// ---- the charger itself (charge_charger_info; the ids are also checked by the database) ----

export const PLUGS = [
  { id: "type2", label: "Type 2", current: "AC" },
  { id: "ccs2", label: "CCS2", current: "DC" },
  { id: "chademo", label: "CHAdeMO", current: "DC" },
  { id: "gbt", label: "GB/T", current: "DC" },
  { id: "bharat_ac", label: "Bharat AC-001", current: "AC" },
  { id: "bharat_dc", label: "Bharat DC-001", current: "DC" },
  { id: "socket_16a", label: "16 A socket", current: "AC" },
] as const;
export type PlugId = (typeof PLUGS)[number]["id"];
export const MOUNT_TEXT = { wall: "Wall mount", stand: "Stand" } as const;
export type Mount = keyof typeof MOUNT_TEXT;

export interface ChargerInfo {
  /** the number under the QR code, six digits */
  code: string | null;
  plug: PlugId | null;
  connectors: number;
  mount: Mount | null;
}

export const plugOf = (id: string | null | undefined) => PLUGS.find((p) => p.id === id) ?? null;
/** "1 Type 2 connector", "2 CCS2 connectors", "2 x 16 A socket"; null while the plug is not known */
export function plugText(i: Pick<ChargerInfo, "plug" | "connectors">): string | null {
  const p = plugOf(i.plug);
  if (!p) return null;
  if (p.id === "socket_16a") return i.connectors > 1 ? `${i.connectors} × ${p.label}` : p.label;
  return `${i.connectors} ${p.label} ${i.connectors === 1 ? "connector" : "connectors"}`;
}
/** "482 913" */
export const codeText = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
/** The six digits somebody typed ("482 913"), or null when it is something else. */
export function readCode(text: string): string | null {
  const t = text.replace(/[\s-]/g, "");
  return /^[1-9]\d{5}$/.test(t) ? t : null;
}

/** Photos of a station: how many, and where a file of the public bucket is. */
export const PHOTOS_MAX = 8;
export const photoUrl = (base: string | undefined, path: string) => `${base?.endsWith("/") ? base.slice(0, -1) : (base ?? "")}/storage/v1/object/public/charge-photos/${path}`;

/** A GST number's shape: state, PAN, entity, Z, check letter. */
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
