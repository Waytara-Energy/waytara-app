// A charger its owner took out of service, and the short update drivers see on it: shared by the customer dashboard and the charge app. Client-safe.
// The database keeps them in charge_chargers (down, down_until, update_text, update_until) and refuses new charges meanwhile.

export type Down = "maintenance" | "out_of_service";
export const DOWN_TEXT: Record<Down, string> = { maintenance: "Under maintenance", out_of_service: "Out of service" };
export const UPDATE_MAX = 80;

const ZONE = "Asia/Kolkata";
/** the day in India of a moment: "2026-12-19" */
export const dayOf = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: ZONE });
/** "6 pm", "10:30 am" */
export const clockText = (t: number) => new Date(t).toLocaleTimeString("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" }).replace(":00", "").toLowerCase();

/** "today, 6 pm", "tomorrow, 10 am", "on Sat 19 Dec, 10:30 am" */
export function whenWords(t: number, now: number): string {
  const day = dayOf(t);
  if (day === dayOf(now)) return `today, ${clockText(t)}`;
  if (day === dayOf(now + 86_400_000)) return `tomorrow, ${clockText(t)}`;
  const d = new Date(t);
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", { timeZone: ZONE, ...o });
  return `on ${part({ weekday: "short" })} ${part({ day: "numeric" })} ${part({ month: "short" })}, ${clockText(t)}`;
}

/** "Back today, 6 pm", "Back tomorrow, 10 am", "Back on Sat 19 Dec, 10:30 am"; null when no time is set or it has passed (it is then no promise any more). */
export function backText(until: string | null | undefined, now: number): string | null {
  const t = until ? Date.parse(until) : NaN;
  return Number.isFinite(t) && t > now ? `Back ${whenWords(t, now)}` : null;
}

/** The return time has passed and the charger is still out of service: its owner should look. */
export const overdue = (until: string | null | undefined, now: number) => !!until && Date.parse(until) <= now;

/** The update as drivers see it now: null when there is none or its last day (in India) is over. */
export const updateNow = (text: string | null | undefined, until: string | null | undefined, now: number): string | null => (text && (!until || until >= dayOf(now)) ? text : null);

/** A day and a time typed in India as a moment: ("2026-12-19", "10:00") -> "2026-12-19T10:00:00+05:30". No time: 9 am. */
export const istMoment = (day: string, time: string) => (day ? `${day}T${time || "09:00"}:00+05:30` : "");
/** The other way: the day and the time in India of a moment, for the form. */
export function istParts(iso: string | null): { day: string; time: string } {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return { day: "", time: "" };
  return { day: dayOf(t), time: new Date(t).toLocaleTimeString("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit" }) };
}
