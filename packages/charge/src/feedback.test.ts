import { describe, expect, it } from "vitest";
import { ratingOf } from "./feedback";

describe("ratingOf", () => {
  it("averages what is shown and counts each number of stars", () => {
    expect(ratingOf([{ stars: 5 }, { stars: 4 }, { stars: 4 }, { stars: 1, hidden: true }])).toEqual({ avg: 4.3, count: 3, stars: [1, 2, 0, 0, 0] });
  });
  it("has nothing to say without a review", () => {
    expect(ratingOf([])).toBeNull();
    expect(ratingOf([{ stars: 1, hidden: true }])).toBeNull();
  });
});
