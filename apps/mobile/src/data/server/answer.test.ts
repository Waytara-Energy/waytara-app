import { describe, expect, it } from "vitest";
import type { PostgrestError } from "@supabase/supabase-js";
import { forTests as t } from "./answer";

const err = (code: string, message: string) => ({ code, message, details: "", hint: "", name: "PostgrestError" }) as PostgrestError;

// how rows of WayTara's own Supabase become the answers the screens already know

const charger = {
  id: "c1", site_id: "s1", code: "440101", name: "ZEV Point", power_kw: 7.4, mount: "wall", price_per_kwh: 15, booking_enabled: false, is_public: true,
  open_from: null, open_to: null, status: "available", down: null, back_text: null,
  sites: { name: "WayTara Office", area: "Mylapore", address: "1 Main Road", lat: 13.03, lng: 80.27, facilities: ["wifi"], update_text: null, note: null,
    open_from: 480, open_to: 1260, weekend_from: null, weekend_to: null, seller_name: "WayTara", gst_rate: 18, listing: "public", site_photos: [{ path: "b.jpg", position: 2 }, { path: "a.jpg", position: 1 }] },
  connectors: [{ number: 1, type: "type2", status: "available", plugged: false }],
};

describe("times", () => {
  it("minutes after midnight and HH:MM go both ways", () => {
    expect(t.hhmm(480)).toBe("08:00");
    expect(t.hhmm(1439)).toBe("23:59");
    expect(t.hhmm(null)).toBeNull();
    expect(t.minutes("21:30")).toBe(1290);
    expect(t.minutes("soon")).toBeNull();
  });
  it("open now follows India time, also past midnight", () => {
    const ist = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 18, h, m) - 330 * 60_000);
    expect(t.openNow(480, 1260, ist(12))).toBe(true);
    expect(t.openNow(480, 1260, ist(22))).toBe(false);
    expect(t.openNow(1320, 120, ist(23))).toBe(true); // 22:00 to 02:00
    expect(t.openNow(1320, 120, ist(3))).toBe(false);
    expect(t.openNow(null, null, ist(3))).toBe(true);
  });
});

describe("a charger", () => {
  it("is free, plugged, in use, offline or yours", () => {
    expect(t.availabilityOf(charger, false)).toBe("free");
    expect(t.availabilityOf({ ...charger, status: "preparing" }, false)).toBe("plugged");
    expect(t.availabilityOf({ ...charger, connectors: [{ plugged: true }] }, false)).toBe("plugged");
    expect(t.availabilityOf({ ...charger, status: "charging" }, false)).toBe("in_use");
    expect(t.availabilityOf({ ...charger, status: "offline" }, false)).toBe("offline");
    expect(t.availabilityOf({ ...charger, down: "maintenance" }, false)).toBe("offline");
    expect(t.availabilityOf({ ...charger, status: "charging" }, true)).toBe("yours");
  });
  it("says why it is down and when it is booked, never by whom", () => {
    const later = new Date(Date.now() + 3600_000).toISOString();
    const s = t.statusOf({ ...charger, down: "broken", back_text: "Back on Monday" }, [{ starts_at: later, ends_at: later, kept_by_site: false, mine: false }]);
    expect(s.down).toBe("out_of_service");
    expect([s.back, s.update]).toEqual(["Back on Monday", null]);
    expect(s.taken).toEqual({ from: later, to: later, block: false, mine: false });
    expect(t.statusOf(charger, []).taken).toBeNull();
  });
  it("shows the driver's own price and the list price beside it", () => {
    const f = t.found(charger, { price: 12, list_price: 15, can_charge: true, offer_id: "o1", gst_rate: 18 }, new Map([["o1", "Weekday shoppers"]]), null, [], false, { lat: 13.03, lng: 80.27 });
    expect(f.price_now).toBe(12);
    expect(f.price_per_kwh).toBe(15);
    expect(f.discount_pct).toBe(20);
    expect(f.offer).toBe("Weekday shoppers");
    expect(f.distance_km).toBe(0);
    expect(f.info).toEqual({ code: "440101", plug: "type2", connectors: 1, mount: "wall" });
    expect(f.place?.photos).toEqual(["a.jpg", "b.jpg"]);
    expect(f.place?.open_from).toBe("08:00");
    expect(f.private).toBe(false);
  });
  it("signed out: the charger's own price, no discount", () => {
    const f = t.found(charger, null, new Map(), null, [], false, null);
    expect(f.price_now).toBe(15);
    expect(f.discount_pct).toBeNull();
    expect(f.registered).toBeNull();
    expect(f.distance_km).toBeNull();
  });
});

describe("the driver's place on a site's list", () => {
  it("free or monthly bill shows as registered; an own price does not", () => {
    expect(t.registeredOf({ can_charge: true, entry_id: "e1", rule: "free" })).toMatchObject({ billing: "free", family: false });
    expect(t.registeredOf({ can_charge: true, entry_id: "e1", rule: "price", monthly_bill: true })).toMatchObject({ billing: "statement" });
    expect(t.registeredOf({ can_charge: true, entry_id: "e1", rule: "price" })).toBeNull();
    expect(t.registeredOf({ can_charge: true, family_member_id: "f1", rule: "usual" })).toMatchObject({ family: true });
    expect(t.registeredOf({ can_charge: false, entry_id: "e1", rule: "free" })).toBeNull();
  });
  it("how a charge was paid", () => {
    expect(t.sourceOf({ pay_method: "monthly_bill" })).toBe("access");
    expect(t.sourceOf({ pay_method: "free", access_entry_id: "e1" })).toBe("access");
    expect(t.sourceOf({ pay_method: "free" })).toBe("free");
    expect(t.sourceOf({ pay_method: "family" })).toBe("family");
    expect(t.sourceOf({ pay_method: "autopay" })).toBe("wallet");
    expect(t.sourceOf({ pay_method: "upi" })).toBe("paid");
  });
});

describe("what the database said", () => {
  it("its own sentences reach the driver; nothing technical does", () => {
    expect(t.said(err("P0001", "This charger is closed now."))).toBe("This charger is closed now.");
    expect(t.said(err("42501", "permission denied for table x"))).toBe("You cannot do that.");
    expect(t.said(err("XX000", "internal"), "Try again.")).toBe("Try again.");
  });
});
