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

/** A GST number's shape: state, PAN, entity, Z, check letter. */
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
