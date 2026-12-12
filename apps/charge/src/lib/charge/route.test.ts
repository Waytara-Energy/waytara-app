import { describe, expect, it } from "vitest";
import { decodePolyline, distanceText, durationText, haversine } from "./route";

describe("route", () => {
  it("decodes Google's polyline example", () => {
    expect(decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual([
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ]);
  });
  it("measures and words distances", () => {
    expect(Math.round(haversine({ lat: 13.0827, lng: 80.2707 }, { lat: 13.0827, lng: 80.2807 }))).toBe(1083);
    expect(distanceText(1234)).toBe("1.2 km");
    expect(distanceText(420)).toBe("400 m");
    expect(durationText(3900)).toBe("1 h 5 min");
  });
});
