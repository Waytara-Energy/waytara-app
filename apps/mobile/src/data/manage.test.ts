import { describe, expect, it } from "vitest";
import { can, chargersOf, mayEdit, mayEditOffer, mayEditUnit, mayOpen, offersOf, PERSONAS, peopleOf, personText, plural, ROLES, sampleSites, seesCharger, seesOffer, seesPerson, seesUnit, sessionNow, type PageName } from "./manage";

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

// ---- every role against every page and item -------------------------------------------------------------------------------------------------------

const PAGES: PageName[] = ["home", "charger", "people", "offers", "units", "bookings", "money", "ratings", "team"];
const OPEN: Record<string, PageName[]> = {
  owner: PAGES,
  manager: ["home", "charger", "people", "offers", "units", "bookings", "money", "ratings"],
  operator: ["home", "charger", "people", "offers", "units", "bookings", "ratings"],
  viewer: ["home", "charger", "people", "offers", "units", "bookings", "ratings"],
  unit: ["home", "charger", "people", "offers", "bookings", "money"],
};

describe.each(PERSONAS.flatMap((p) => Object.entries(p.seats).map(([siteId, seat]) => ({ who: `${p.name} at ${siteId}`, site: sites.find((s) => s.id === siteId)!, seat }))))("$who", ({ site, seat }) => {
  it("opens exactly the pages of the role", () => {
    expect(PAGES.filter((pg) => mayOpen(seat, pg))).toEqual(OPEN[seat.role]);
  });

  it("sees only the chargers given", () => {
    const seen = chargersOf(site, seat).map((c) => c.id);
    if (seat.chargers) expect(seen.sort()).toEqual([...seat.chargers].sort());
    else expect(seen).toHaveLength(site.chargers.length);
    for (const c of site.chargers) expect(seesCharger(seat, c.id)).toBe(seen.includes(c.id));
  });

  it("sees only its own people, and changes only what the role allows", () => {
    const seen = peopleOf(site, seat);
    for (const p of site.people) {
      const sees = seen.includes(p);
      expect(seesPerson(site, seat, p)).toBe(sees);
      if (seat.role === "unit") expect(sees).toBe(p.unitId === seat.unitId);
      // a person on the list charges somewhere this seat can see
      if (sees && seat.chargers) {
        const theirs = p.chargers ?? (p.unitId ? site.units.find((u) => u.id === p.unitId)!.chargers : site.chargers.map((c) => c.id));
        expect(theirs.some((id) => seat.chargers!.includes(id))).toBe(true);
      }
      expect(mayEdit(seat, p)).toBe((seat.role === "owner" || seat.role === "manager" || (seat.role === "unit" && p.unitId === seat.unitId)) && true);
    }
    expect(mayEdit(seat, null)).toBe(["owner", "manager", "unit"].includes(seat.role));
  });

  it("sees and changes only the offers it may", () => {
    for (const o of site.offers) {
      expect(seesOffer(seat, o)).toBe(seat.role !== "unit" || o.by === seat.unitId);
      expect(mayEditOffer(seat, o)).toBe(seat.role === "owner" || seat.role === "manager" || (seat.role === "unit" && o.by === seat.unitId));
    }
    expect(mayEditOffer(seat, null)).toBe(["owner", "manager", "unit"].includes(seat.role));
  });

  it("units: a unit admin sees only its own; only the owner and manager change them", () => {
    for (const u of site.units) {
      const expected = seat.role === "unit" ? u.id === seat.unitId : !seat.chargers || u.chargers.some((id) => seat.chargers!.includes(id));
      expect(seesUnit(seat, u)).toBe(expected);
      // whoever sees a unit sees only the unit's people they may see anyway
      if (seat.role === "unit" && expected) expect(site.people.filter((p) => p.unitId === u.id).every((p) => seesPerson(site, seat, p))).toBe(true);
    }
    expect(mayEditUnit(seat)).toBe(seat.role === "owner" || seat.role === "manager");
  });
});

it("every persona's seats point at real sites, chargers and units", () => {
  for (const p of PERSONAS)
    for (const [siteId, seat] of Object.entries(p.seats)) {
      const site = sites.find((s) => s.id === siteId)!;
      expect(site).toBeTruthy();
      for (const id of seat.chargers ?? []) expect(site.chargers.some((c) => c.id === id)).toBe(true);
      if (seat.role === "unit") {
        const u = site.units.find((x) => x.id === seat.unitId)!;
        expect(u).toBeTruthy();
        // a unit admin is given exactly the unit's chargers
        expect([...(seat.chargers ?? [])].sort()).toEqual([...u.chargers].sort());
      }
    }
});

it("the sample is consistent: people's units and chargers exist, numbers are unique per site", () => {
  for (const s of sites) {
    const phones = s.people.map((p) => p.phone);
    expect(new Set(phones).size).toBe(phones.length);
    for (const p of s.people) {
      if (p.unitId) expect(s.units.some((u) => u.id === p.unitId)).toBe(true);
      for (const id of p.chargers ?? []) expect(s.chargers.some((c) => c.id === id)).toBe(true);
    }
    for (const u of s.units) for (const id of u.chargers) expect(s.chargers.some((c) => c.id === id)).toBe(true);
    for (const o of s.offers) if (o.by) expect(s.units.some((u) => u.id === o.by)).toBe(true);
    for (const b of s.bookings) expect(s.chargers.some((c) => c.id === b.charger)).toBe(true);
    // a unit's use is what its people used
    for (const u of s.units) expect(u.used).toBeCloseTo(s.people.filter((p) => p.unitId === u.id).reduce((a, p) => a + p.used.month, 0), 1);
  }
});
