import { describe, expect, it } from "vitest";
import { dayStart, holdsNow, nextDays, onDay, spanText, takenText } from "./booking";

const NOW = Date.parse("2026-12-18T16:00:00+05:30"); // a Friday, 4 pm in India
const at = (s: string) => `${s}:00+05:30`;
const t = (from: string, to: string, more = {}) => ({ from: at(from), to: at(to), block: false, mine: false, ...more });

describe("booking", () => {
  it("says when a charger is taken", () => {
    expect(takenText(t("2026-12-18T17:30", "2026-12-18T18:30"), NOW)).toBe("Booked from 5:30 pm");
    expect(takenText(t("2026-12-18T15:30", "2026-12-18T18:00"), NOW)).toBe("Booked until 6 pm");
    expect(takenText(t("2026-12-18T15:30", "2026-12-19T09:00", { block: true }), NOW)).toBe("Reserved by the site until tomorrow, 9 am");
    expect(takenText(t("2026-12-18T17:00", "2026-12-18T18:00", { mine: true }), NOW)).toBe("You booked it from 5 pm");
    expect(takenText(t("2026-12-18T14:00", "2026-12-18T16:00"), NOW)).toBeNull();
    expect(takenText(null, NOW)).toBeNull();
  });
  it("keeps others out from 5 minutes before, never the one who booked", () => {
    expect(holdsNow(t("2026-12-18T16:05", "2026-12-18T17:00"), NOW)).toBe(true);
    expect(holdsNow(t("2026-12-18T16:06", "2026-12-18T17:00"), NOW)).toBe(false);
    expect(holdsNow(t("2026-12-18T15:00", "2026-12-18T16:00"), NOW)).toBe(false);
    expect(holdsNow(t("2026-12-18T15:30", "2026-12-18T17:00", { mine: true }), NOW)).toBe(false);
  });
  it("lists the next days, India's", () => {
    expect(nextDays(Date.parse("2026-12-17T19:00:00Z"), 3)).toEqual([
      { day: "2026-12-18", top: "Today", date: "18" },
      { day: "2026-12-19", top: "Sat", date: "19" },
      { day: "2026-12-20", top: "Sun", date: "20" },
    ]);
  });
  it("puts a time on its day", () => {
    const night = { start_at: at("2026-12-18T18:00"), end_at: at("2026-12-19T06:00") };
    expect(onDay(night, "2026-12-18")).toEqual({ left: 75, width: 25 });
    expect(onDay(night, "2026-12-19")).toEqual({ left: 0, width: 25 });
    expect(onDay(night, "2026-12-20")).toBeNull();
    expect(dayStart("2026-12-19")).toBe(Date.parse("2026-12-18T18:30:00Z"));
  });
  it("writes a time in words", () => {
    expect(spanText(at("2026-12-18T16:00"), at("2026-12-18T17:30"))).toBe("4 pm to 5:30 pm");
    expect(spanText(at("2026-12-18T22:00"), at("2026-12-19T00:00"))).toBe("10 pm to midnight");
    expect(spanText(at("2026-12-18T22:00"), at("2026-12-19T06:00"))).toBe("Fri 18 Dec, 10 pm to Sat 19 Dec, 6 am");
  });
});
