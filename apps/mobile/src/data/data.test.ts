import { describe, expect, it } from "vitest";
import { afterAdding, AUTO_OFF, owedOf, spendable, topsUp, type AutoPay } from "./autopay";
import { reportOk } from "./help";
import { CHARGERS, findChargers, hoursText, kmText, kwhFor, plugText, stateText, typeKey } from "./chargers";
import { billedKwh, billOf, gstIn, minutesFor, minutesText, rupees, taxOf, withGst } from "./money";
import { canStart, countText, daysFrom, holdEnd, kwhUntil, MIN, minutesForUnits, nextTaken, phaseOf, startAt, startsOf, whenText } from "./booking";
import { kmBetween, kmTo, nearest, ring, zoomFor } from "./here";
import { inHours, leftOf, minuteText, NO_LIMITS, readLimit, stepMinute, todayLimit, usedOf } from "./limits";
import { WORDING } from "./notices";
import { emailHints } from "./person";
import { readScan } from "./scan";
import { readTap, TAP_OFF, tapJob, tapText } from "./tap";
import { findModels, kmFor, MODELS } from "./vehicles";
import { code39 } from "./barcode";

describe("amount", () => {
  it("gives the kWh for the rupees, never rounded up", () => {
    expect(kwhFor(500, 15)).toBe(33.33);
    expect(kwhFor(100, 16.2)).toBe(6.17);
    expect(kwhFor(45, 15)).toBe(3);
  });
  it("types like a calculator with two decimals and a ceiling", () => {
    expect(["5", "0", "0"].reduce(typeKey, "")).toBe("500");
    expect([".", "5"].reduce(typeKey, "")).toBe("0.5");
    expect(typeKey("1.25", "9")).toBe("1.25");
    expect(typeKey("1.2", ".")).toBe("1.2");
    expect(typeKey("10000", "0")).toBe("10000");
    expect(typeKey("5", "del")).toBe("");
  });
});

describe("vehicle search", () => {
  it("finds by brand, model or both, however it is typed", () => {
    expect(findModels("nexon", null).map((m) => m.model)).toEqual(["Nexon EV"]);
    expect(findModels("tata punch", null)).toHaveLength(1);
    expect(findModels("ipace", null)[0].model).toBe("I-Pace");
    expect(findModels("", "Kia")).toHaveLength(4);
    expect(findModels("zzz", null)).toHaveLength(0);
  });
  it("leaves only the variants that were asked for", () => {
    const [nexon] = findModels("nexon empowered 45", null);
    expect(nexon.variants.map((v) => v.variant)).toEqual(["Empowered 45", "Empowered+ A 45", "Empowered+ A 45 Dark", "Empowered+ A 45 Red Dark"]);
    expect(nexon.variants[0]).toMatchObject({ kwh: 45, km: 489 });
  });
  it("has every variant once, with numbers that can be true", () => {
    for (const m of MODELS) {
      expect(new Set(m.variants.map((v) => v.variant)).size, m.model).toBe(m.variants.length);
      for (const v of m.variants) if (v.kwh && v.km) expect(v.km / v.kwh, `${m.model} ${v.variant}`).toSatisfy((x: number) => x > 4 && x < 14);
    }
  });
  it("says how far a charge takes the car, carefully", () => {
    expect(kmFor(10, { brand: "Tata", model: "Nexon EV", variant: "Creative 45", kwh: 45, km: 489 })).toBe(81);
    expect([kmFor(10), kmFor(0.1)]).toEqual([60, 0]);
  });
});

describe("what a charger says about itself", () => {
  it("names why it cannot be used", () => {
    expect(CHARGERS.map(stateText)).toEqual(["Available", "Available", "Available", "Free in 25 min", "Offline", "Under maintenance", "Offline"]);
  });
  it("names the connectors and the hours", () => {
    expect([CHARGERS[0], CHARGERS[1], CHARGERS[5]].map(plugText)).toEqual(["1 Type 2 connector", "2 CCS2 connectors", "16 A socket"]);
    expect([hoursText(CHARGERS[0], 1), hoursText(CHARGERS[3], 4), hoursText(CHARGERS[3], 0)]).toEqual(["Open all day", "10 am to 10 pm", "9 am to 11 pm"]);
  });
  it("has ratings that add up", () => {
    for (const { rating: r, site } of CHARGERS)
      if (r?.stars) {
        expect(r.stars.reduce((a, b) => a + b), site).toBe(r.count);
        expect(r.stars.reduce((a, n, i) => a + n * (5 - i), 0) / r.count, site).toBeCloseTo(r.avg, 1);
      }
  });
});

describe("email", () => {
  it("offers the rest of the address", () => {
    expect(emailHints("asha")[0]).toBe("asha@gmail.com");
    expect(emailHints("asha@o")).toEqual(["asha@outlook.com"]);
    expect([emailHints("a"), emailHints("asha@gmail.com"), emailHints("a b"), emailHints("asha@work.in")]).toEqual([[], [], [], []]);
  });
});

describe("money of a charge", () => {
  it("adds GST on top of the amount typed: ₹10 at 18 % is ₹11.80, of it ₹0.90 CGST and ₹0.90 SGST", () => {
    const total = withGst(10, 18);
    expect(total).toBe(11.8);
    expect(taxOf(total, 18)).toEqual({ base: 10, gst: 1.8, cgst: 0.9, sgst: 0.9, half: 9 });
  });
  it("writes rupees the Indian way", () => {
    expect([0, 15, 16.2, 1500, 123456.5, 1234567, -40].map(rupees)).toEqual(["₹0", "₹15", "₹16.20", "₹1,500", "₹1,23,456.50", "₹12,34,567", "-₹40"]);
  });
  it("gives back what was not used, never charging more than was paid", () => {
    expect(billOf(500, 12.4, 15)).toEqual({ cost: 186, back: 314 });
    expect(billOf(500, 33.34, 15)).toEqual({ cost: 500, back: 0 });
    expect(billOf(100, 0, 15)).toEqual({ cost: 0, back: 100 });
  });
  it("bills the kWh that the receipt prints", () => {
    expect([6.1111, 33.3333, 12.4, 0.29].map(billedKwh)).toEqual([6.11, 33.33, 12.4, 0.29]);
    expect(billOf(500, billedKwh(6.1111), 15).cost).toBe(91.65);
  });
  it("finds the GST inside a price, and the time", () => {
    expect(gstIn(118)).toBe(18);
    expect(minutesFor(7.4, 7.4)).toBe(60);
    expect([5, 60, 271].map(minutesText)).toEqual(["5 min", "1 h", "4 h 31 min"]);
  });
});

describe("charger search", () => {
  it("finds by words and filters, nearest first", () => {
    expect(findChargers("", []).map((c) => c.km)).toEqual([1.6, 2.1, 2.4, 3.8, 4.3, 4.8, 5.2]);
    expect(findChargers("waytara zev", []).map((c) => c.id)).toEqual(["office"]);
    expect(findChargers("", ["free", "dc"]).map((c) => c.id)).toEqual(["hub"]);
    expect(findChargers("", ["socket"]).map((c) => c.id)).toEqual(["office2"]);
    expect(findChargers("", ["ccs2"]).map((c) => c.id)).toEqual(["hub"]);
    expect(findChargers("", ["ac", "offers"]).map((c) => c.id)).toEqual(["office"]);
  });
});

describe("booking", () => {
  const at = (h: number, m = 0, d = 16) => new Date(2026, 11, d, h, m).getTime();
  const [office, mall] = [CHARGERS[0], CHARGERS[3]];
  const span = { start: at(18, 30), end: at(19, 30) };
  it("holds the charger for 10 minutes after the booked time, not a second longer", () => {
    expect(holdEnd(span)).toBe(at(18, 40));
    expect(phaseOf(span, at(18, 29))).toBe("before");
    expect(phaseOf(span, at(18, 30))).toBe("hold");
    expect(phaseOf(span, at(18, 40) - 1)).toBe("hold");
    expect(phaseOf(span, at(18, 40))).toBe("over");
    expect([at(18, 14), at(18, 15), at(18, 39), at(18, 40)].map((t) => canStart(span, t))).toEqual([false, true, true, false]);
  });
  it("offers half hours from now on, and not the taken ones", () => {
    const list = startsOf(office, at(0), 60, [{ start: at(19), end: at(20) }], at(17, 10));
    expect(list[0].at).toBe(at(17, 30));
    expect(list.filter((x) => !x.free).map((x) => x.at)).toEqual([at(18, 30), at(19), at(19, 30)]);
    expect(list.at(-1)!.at).toBe(at(23, 30));
  });
  it("keeps to the opening hours", () => {
    const list = startsOf(mall, at(0, 0, 17), 120, [], at(17, 10));
    expect([list[0].at, list.at(-1)!.at]).toEqual([at(10, 0, 17), at(20, 0, 17)]);
  });
  it("keeps to other hours at the weekend", () => {
    const list = startsOf(mall, at(0, 0, 19), 60, [], at(17, 10));
    expect([list[0].at, list.at(-1)!.at]).toEqual([at(9, 0, 19), at(22, 0, 19)]);
  });
  it("moves a press to a start that still covers it", () => {
    const list = startsOf(office, at(0), 120, [{ start: at(20), end: at(21) }], at(17, 10));
    expect(startAt(list, at(17, 30), 120)).toBe(at(17, 30));
    // 7 pm is free, but two hours from there are not: from 6 pm they are
    expect(startAt(list, at(19), 120)).toBe(at(18));
    expect(startAt(list, at(20, 30), 120)).toBeNull();
  });
  it("finds the time that units need", () => {
    expect([minutesForUnits(7.4, 7.4), minutesForUnits(10, 7.4), minutesForUnits(1, 30), minutesForUnits(30, 30)]).toEqual([60, 90, 30, 60]);
  });
  it("ends a charge when the next booking starts", () => {
    const taken = [{ start: at(22), end: at(23) }, span, { start: at(8), end: at(9) }];
    expect(nextTaken(taken, at(17))).toBe(span);
    expect(kwhUntil(7.4, at(17), at(18, 30))).toBe(11.1);
  });
  it("writes days and times, and counts down", () => {
    expect(daysFrom(at(17))).toHaveLength(7);
    expect(whenText(at(18, 30), at(17))).toBe("Today, 6:30 pm");
    expect(whenText(at(9, 0, 17), at(17))).toBe("Tomorrow, 9 am");
    expect([5 * MIN, 4 * MIN + 31_200, 900, -5].map(countText)).toEqual(["5:00", "4:32", "0:01", "0:00"]);
  });
});

describe("AutoPay", () => {
  const on: AutoPay = { status: "on", below: 200, topup: 500, app: "gpay", since: 0 };
  it("lends nothing: only the wallet pays, less what is set aside", () => {
    expect([spendable(240, 0), spendable(240, 100), spendable(240, 700), spendable(-185.5, 0)]).toEqual([240, 140, 0, 0]);
    expect([owedOf(240), owedOf(-185.5)]).toEqual([0, 185.5]);
  });
  it("tops up only when on and the wallet is below the amount chosen", () => {
    expect([topsUp(on, 199, 0), topsUp(on, 200, 0), topsUp(on, 300, 150), topsUp({ ...on, status: "pending" }, 0, 0), topsUp(AUTO_OFF, 0, 0)]).toEqual([true, false, true, false, false]);
  });
  it("works again only when nothing is due", () => {
    const refused: AutoPay = { ...on, status: "refused" };
    expect([afterAdding(refused, -5).status, afterAdding(refused, 0).status, afterAdding(AUTO_OFF, 100).status]).toEqual(["refused", "on", "off"]);
  });
});

describe("help", () => {
  it("needs a problem, and words for something else", () => {
    expect([reportOk(null, "long enough text"), reportOk("start", ""), reportOk("other", "no"), reportOk("other", "The cable is too short")]).toEqual([false, true, false, true]);
  });
});

describe("limits", () => {
  const now = new Date(2026, 11, 16, 12).getTime(); // a Wednesday
  const c = (d: number, kwh: number, by = "gpay") => ({ end: new Date(2026, 11, d, 9).getTime(), kwh, by });
  it("adds up what was paid for since midnight, Monday and the first", () => {
    expect(usedOf([c(16, 4), c(16, 9, "free"), c(14, 3.3), c(13, 10), c(1, 2), { ...c(1, 50), end: new Date(2026, 10, 30).getTime() }], now)).toEqual({ day: 4, week: 7.3, month: 19.3 });
  });
  it("leaves the smallest rest, never less than nothing", () => {
    expect(leftOf(NO_LIMITS, { day: 9, week: 9, month: 9 })).toBeNull();
    expect(leftOf({ day: 10, week: null, month: 20 }, { day: 4, week: 7, month: 19.3 })).toBe(0.7);
    expect(leftOf({ day: 3, week: null, month: null }, { day: 4, week: 7, month: 19 })).toBe(0);
  });
  it("reads what is typed", () => {
    expect(["", "12,5", "0", "x", "7"].map(readLimit)).toEqual([null, 12.5, undefined, undefined, 7]);
  });
});

describe("scanning a charger", () => {
  it("knows the sticker's address and the typed number", () => {
    expect(readScan("https://charge.waytaraenergy.com/c/office")).toMatchObject({ kind: "charger", c: { id: "office" } });
    expect(readScan("https://charge.waytaraenergy.com/c/hub/?src=sticker")).toMatchObject({ c: { id: "hub" } });
    expect(readScan(" 1004 ")).toMatchObject({ c: { id: "mall" } });
  });
  it("knows the site code of the dashboard, which shows every charger there", () => {
    expect(readScan("https://charge.waytaraenergy.com/s/hub")).toMatchObject({ kind: "site", list: [{ id: "hub" }] });
    const site = readScan("https://charge.waytaraenergy.com/s/3f2b8c1e-7a4d-4e0b-9c55-0d1e2f3a4b5c");
    expect(site.kind === "site" && site.list.map((c) => c.id)).toEqual(["office", "office2"]);
    expect(readScan("https://charge.waytaraenergy.com/s/nothing").kind).toBe("unknown");
  });
  it("does not open other codes", () => {
    expect(readScan("9999").kind).toBe("unknown");
    expect(readScan("https://charge.waytaraenergy.com/c/nothing").kind).toBe("unknown");
    for (const t of ["", "upi://pay?pa=x@y", "https://charge.waytaraenergy.com.evil.in/c/office", "http://charge.waytaraenergy.com/c/office", "https://evil.in/?https://charge.waytaraenergy.com/c/office"]) expect(readScan(t).kind).toBe("other");
  });
});

describe("family extras", () => {
  const wed = new Date(2026, 11, 16, 12).getTime();
  it("carries the rest of the day's limit forward from Monday", () => {
    expect(todayLimit(10, false, { day: 2, week: 18, month: 18 }, wed)).toBe(10);
    // three days of 10 with 16 before today: 14 for today
    expect(todayLimit(10, true, { day: 2, week: 18, month: 18 }, wed)).toBe(14);
    expect(todayLimit(10, true, { day: 0, week: 35, month: 35 }, wed)).toBe(0);
  });
  it("knows the hours, over midnight too", () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 16, h, m).getTime();
    expect(inHours(null, at(3))).toBe(true);
    expect([inHours({ from: 360, to: 1320 }, at(6)), inHours({ from: 360, to: 1320 }, at(22))]).toEqual([true, false]);
    expect([inHours({ from: 1320, to: 360 }, at(23)), inHours({ from: 1320, to: 360 }, at(5, 59)), inHours({ from: 1320, to: 360 }, at(12))]).toEqual([true, true, false]);
  });
  it("writes the hours and steps around the clock", () => {
    expect([minuteText(0), minuteText(630), minuteText(720), minuteText(1410)]).toEqual(["12 am", "10:30 am", "12 pm", "11:30 pm"]);
    expect([stepMinute(0, -30), stepMinute(1410, 30)]).toEqual([1410, 0]);
  });
});

describe("notifications", () => {
  it("fit on a lock screen", () => {
    const all = [WORDING.done("Green Park Residency", "33.3 kWh", "₹499.50"), WORDING.early("Green Park Residency", "the power went off"), WORDING.nostart("Green Park Residency"), WORDING.soon("Green Park Residency", "10:30 am"), WORDING.hold("Green Park Residency"), WORDING.missed("Green Park Residency"), WORDING.free("Green Park Residency"), WORDING.refund("₹1,114"), WORDING.refused("₹1,185"), WORDING.answer("Q1OVSV")];
    for (const n of all) {
      expect(n.title.length).toBeLessThanOrEqual(32);
      expect(n.body.length).toBeLessThanOrEqual(120);
    }
  });
});

describe("tap to charge", () => {
  const [office, , home] = CHARGERS;
  it("pays for an amount, for units (with 18% GST), or up to the most", () => {
    expect(tapJob(TAP_OFF, office, 5000)).toMatchObject({ by: "wallet", paid: 200 });
    expect(tapJob({ ...TAP_OFF, how: "units", units: 10 }, office, 5000)).toEqual({ by: "wallet", paid: 177, kwh: 10 });
    expect(tapJob({ ...TAP_OFF, how: "full" }, office, 5000).paid).toBe(1000);
    expect([tapJob({ ...TAP_OFF, how: "full" }, office, 240).paid, tapJob({ ...TAP_OFF, how: "full" }, office, 40).paid]).toEqual([240, 1000]);
  });
  it("takes free kWh first, and the wallet when they are used", () => {
    expect(tapJob(TAP_OFF, home, 5000)).toEqual({ by: "free", paid: 0, kwh: 7.5 });
    expect(tapJob({ ...TAP_OFF, how: "units", units: 5 }, home, 5000).kwh).toBe(5);
    expect(tapJob(TAP_OFF, { ...home, free: { day: 10, dayUsed: 10, month: 100, monthUsed: 42 } }, 5000).by).toBe("wallet");
  });
  it("takes whole numbers in the range only", () => {
    expect([readTap("amount", "9"), readTap("amount", "10"), readTap("amount", "10001"), readTap("units", "1.5"), readTap("units", ""), readTap("most", "500")]).toEqual([null, 10, null, null, null, 500]);
    expect(tapText({ ...TAP_OFF, how: "full" })).toBe("Until full, at most ₹1,000");
  });
});

describe("where the phone is", () => {
  const central = { lat: 13.0827, lng: 80.2757, acc: 12 };
  const airport = { lat: 12.9941, lng: 80.1709, acc: 12 };
  it("measures distances and finds the nearest charger", () => {
    expect(kmBetween(central, airport)).toBeCloseTo(15.04, 0);
    expect(kmBetween(central, central)).toBe(0);
    const [office] = CHARGERS;
    expect(kmTo(null, office)).toBe(1.6);
    expect(CHARGERS[nearest({ lat: office.lat + 0.0002, lng: office.lng, acc: 5 }, CHARGERS)].id).toBe("office");
    expect(findChargers("", [], CHARGERS, (c) => kmTo(central, c))[0].id).toBe("mall");
  });
  it("writes distances", () => {
    expect([0.004, 0.28, 0.96, 2.14, 1745.3].map(kmText)).toEqual(["10 m", "280 m", "1.0 km", "2.1 km", "1,745 km"]);
  });
  it("shows a rough position from further away, with its circle in view", () => {
    expect(zoomFor(central)).toBe(15.4);
    expect(zoomFor({ ...central, acc: 3000 })).toBeLessThan(13);
    const r = ring({ ...central, acc: 1000 });
    expect(r[0]).toEqual(r[r.length - 1]);
    for (const [lng, lat] of r) expect(kmBetween(central, { lat, lng })).toBeCloseTo(1, 1);
  });
});

describe("the barcode on the receipt", () => {
  it("starts and ends with a star and has nine bars and gaps for each sign", () => {
    const b = code39("7F3A21");
    // eight signs of nine, and a gap between each two
    expect(b).toHaveLength(8 * 9 + 7);
    expect(b.slice(0, 9)).toEqual(b.slice(-9));
    expect(b.slice(0, 9).filter((w) => w === 3)).toHaveLength(3);
  });
});

import { plateOf } from "./vehicles";
describe("number plate", () => {
  it("keeps capitals, digits, spaces and dashes", () => {
    expect(plateOf(" tn 09  ab 1234 ")).toBe("TN 09 AB 1234");
    expect(plateOf("KA-01-MX-9")).toBe("KA-01-MX-9");
  });
  it("refuses what cannot be a plate", () => {
    expect(plateOf("ab")).toBeNull();
    expect(plateOf("TN 09 AB 1234 5678")).toBeNull();
  });
});
