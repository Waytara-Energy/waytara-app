import { describe, expect, it } from "vitest";
import { can, chargersOf, mayEdit, offersOf, PERSONAS, peopleOf, personText, plural, ROLES, sampleSites, sessionNow } from "./manage";

const sites = sampleSites(Date.UTC(2026, 11, 18, 6, 0));
const mall = sites.find((s) => s.id === "lakeview")!;
const seat = (id: string) => PERSONAS.find((p) => p.id === id)!.seats.lakeview;

describe("roles", () => {
  it("the owner may do everything, a viewer nothing", () => {
    expect(ROLES.owner.rights).toHaveLength(6);
    expect(can(seat("viewer"), "operate")).toBe(false);
    expect(can(seat("operator"), "operate")).toBe(true);
    expect(can(seat("operator"), "money")).toBe(false);
    expect(can(seat("manager"), "team")).toBe(false);
  });

  it("a person sees only the chargers they were given", () => {
    expect(chargersOf(mall, seat("operator")).map((c) => c.id)).toEqual(["m1", "m2", "m3"]);
    expect(chargersOf(mall, seat("manager"))).toHaveLength(6);
  });

  it("a unit admin sees and changes only the unit's own people and offers", () => {
    const store = seat("store");
    const mine = peopleOf(mall, store);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((p) => p.unitId === "u-cafe")).toBe(true);
    expect(offersOf(mall, store).every((o) => o.by === "u-cafe")).toBe(true);
    const other = mall.people.find((p) => p.unitId === "u-trend")!;
    expect(mayEdit(store, other)).toBe(false);
    expect(mayEdit(store, mine[0])).toBe(true);
    expect(mayEdit(seat("viewer"), mine[0])).toBe(false);
  });
});

describe("texts", () => {
  it("says a person's price and limits", () => {
    const p = mall.people.find((x) => x.id === "p3")!;
    expect(personText(p, 16)).toBe("25% off · 15 kWh a day · 30 days left");
  });

  it("names kinds of people", () => {
    expect(plural("Employee")).toBe("Employees");
    expect(plural("Staff")).toBe("Staff");
  });
});

it("a running charge grows with the time", () => {
  const start = 0;
  const s = { who: "A", phone: "9999900000", car: "X", start, kw: 30, by: "UPI" as const };
  expect(sessionNow(s, 20, start + 30 * 60_000)).toEqual({ kwh: 15, cost: 300, minutes: 30 });
  expect(sessionNow({ ...s, by: "Free" }, 20, start + 30 * 60_000).cost).toBe(0);
});
