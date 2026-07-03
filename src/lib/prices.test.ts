import { describe, expect, it } from "vitest";
import { CARAT_RATIOS, gramPrice, priceChange, type Snapshot } from "./prices";

describe("gramPrice", () => {
  // Validated against uaegoldprices.com on 2026-07-03:
  // spot 4176.10, AED 3.6725 → 24k 493.08 (site showed 492.63 a few hours earlier)
  it("computes 24k AED per gram from spot", () => {
    expect(gramPrice(4176.100098, 3.6725, "24")).toBeCloseTo(493.08, 1);
  });

  it("computes lower carats by exact carat ratio", () => {
    const spot = 4176.100098;
    const aed = 3.6725;
    const k24 = gramPrice(spot, aed, "24");
    expect(gramPrice(spot, aed, "22")).toBeCloseTo((k24 * 22) / 24, 6);
    expect(gramPrice(spot, aed, "21")).toBeCloseTo((k24 * 21) / 24, 6);
    expect(gramPrice(spot, aed, "18")).toBeCloseTo((k24 * 18) / 24, 6);
  });

  it("USD price is spot divided by grams per troy ounce", () => {
    expect(gramPrice(3110.35, 1, "24")).toBeCloseTo(100, 6);
  });

  it("carat ratios are exact fractions of 24", () => {
    expect(CARAT_RATIOS["22"]).toBe(22 / 24);
    expect(CARAT_RATIOS["21"]).toBe(21 / 24);
    expect(CARAT_RATIOS["18"]).toBe(18 / 24);
  });
});

describe("priceChange", () => {
  const snap = (spot: number, aed: number): Snapshot => ({
    spotUsdOz: spot,
    fxRates: { AED: aed },
    fetchedAt: new Date(),
  });

  it("computes percentage and absolute 24k change", () => {
    const change = priceChange(snap(4200, 3.6725), snap(4000, 3.6725), "AED");
    expect(change).not.toBeNull();
    expect(change!.pct).toBeCloseTo(5, 5);
    expect(change!.abs24k).toBeCloseTo(gramPrice(200, 3.6725, "24"), 5);
  });

  it("returns null when currency missing from either snapshot", () => {
    expect(priceChange(snap(4200, 3.6725), snap(4000, 3.6725), "XXX")).toBeNull();
  });
});
