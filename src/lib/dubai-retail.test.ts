import { describe, expect, it } from "vitest";
import { parseDubaiRetailHtml } from "./prices";
import { DUBAI_RETAIL_HTML } from "./__fixtures__/dubai-retail-response";

describe("parseDubaiRetailHtml — prices", () => {
  it("parses all four karats from the real Century Gold fragment", () => {
    const { prices } = parseDubaiRetailHtml(DUBAI_RETAIL_HTML);
    expect(prices["24"]).toBe(496.5);
    expect(prices["22"]).toBe(459.75);
    expect(prices["21"]).toBe(440.75);
    expect(prices["18"]).toBe(377.75);
  });

  it("strips thousands separators", () => {
    const html = `
      <div class="cgs-card-price">
        <span class="cg-aed-symbol" aria-hidden="true"></span>1,496.00
      </div>
      <div class="cgs-card-karat">24K GOLD</div>`;
    expect(parseDubaiRetailHtml(html).prices["24"]).toBe(1496.0);
  });

  it("throws on a garbage fragment with no prices", () => {
    expect(() => parseDubaiRetailHtml("<div>no gold here</div>")).toThrow();
  });
});

describe("parseDubaiRetailHtml — timestamp", () => {
  const now = new Date("2026-07-11T10:00:00.000Z");

  it("parses 'Last Updated at DD Mon YYYY HH:MM AM UAE Time'", () => {
    const html = `
      <div class="cgs-card-price">
        <span class="cg-aed-symbol"></span>496.50
      </div>
      <div class="cgs-card-karat">24K GOLD</div>
      <div class="cgs-card-updated">- Last Updated at 11 Jul 2026 11:30 AM UAE Time</div>`;
    const { sourceUpdatedAt } = parseDubaiRetailHtml(html, now);
    // 11:30 AM UAE (UTC+4) = 07:30 UTC
    expect(sourceUpdatedAt).toBe("2026-07-11T07:30:00.000Z");
  });

  it("handles PM timestamps", () => {
    const html = `
      <div class="cgs-card-price">
        <span class="cg-aed-symbol"></span>496.50
      </div>
      <div class="cgs-card-karat">24K GOLD</div>
      <div class="cgs-card-updated">- Last Updated at 11 Jul 2026 2:15 PM UAE Time</div>`;
    const { sourceUpdatedAt } = parseDubaiRetailHtml(html, now);
    // 2:15 PM UAE (UTC+4) = 10:15 UTC
    expect(sourceUpdatedAt).toBe("2026-07-11T10:15:00.000Z");
  });

  it("handles 12 AM (midnight) correctly", () => {
    const html = `
      <div class="cgs-card-price">
        <span class="cg-aed-symbol"></span>496.50
      </div>
      <div class="cgs-card-karat">24K GOLD</div>
      <div class="cgs-card-updated">- Last Updated at 11 Jul 2026 12:00 AM UAE Time</div>`;
    const { sourceUpdatedAt } = parseDubaiRetailHtml(html, now);
    // 12:00 AM UAE (UTC+4) = 8:00 PM previous day UTC
    expect(sourceUpdatedAt).toBe("2026-07-10T20:00:00.000Z");
  });

  it("falls back to now when the label is missing", () => {
    const html = `
      <div class="cgs-card-price">
        <span class="cg-aed-symbol"></span>496.50
      </div>
      <div class="cgs-card-karat">24K GOLD</div>`;
    const { sourceUpdatedAt } = parseDubaiRetailHtml(html, now);
    expect(sourceUpdatedAt).toBe(now.toISOString());
  });
});
