import { describe, expect, it, vi } from "vitest";

// the pictures themselves are files for the phone; here only which one is chosen matters
vi.mock("./car-pictures", () => ({
  CAR_PICTURES: [
    { brand: "Mercedes", model: "EQS", key: "mercedes_eqs", ratio: 3, src: 1 },
    { brand: "Mercedes", model: "EQS SUV", key: "mercedes_eqs_suv", ratio: 2.5, src: 2 },
    { brand: "Tata", model: "Nexon EV", key: "tata_nexon_ev", ratio: 2.7, src: 3 },
  ],
}));
const { carPicture } = await import("./car-picture");

describe("the picture of a car", () => {
  it("finds it by brand and model, or by the full name with the variant", () => {
    expect(carPicture({ brand: "Tata", model: "Nexon EV", variant: "Creative 45" } as never)?.key).toBe("tata_nexon_ev");
    expect(carPicture("Tata Nexon EV Empowered+ A 45")?.key).toBe("tata_nexon_ev");
  });
  it("takes the longest match, and nothing for an unknown car", () => {
    expect(carPicture("Mercedes EQS SUV 580")?.key).toBe("mercedes_eqs_suv");
    expect(carPicture("Mercedes EQS 580")?.key).toBe("mercedes_eqs");
    expect(carPicture({ brand: "Ola", model: "S1" })).toBeNull();
    expect(carPicture(null)).toBeNull();
  });
});
