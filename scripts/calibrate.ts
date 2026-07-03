/**
 * Calibration check: compare our computed AED gram prices against
 * uaegoldprices.com (the UAE's trusted source). Tolerance 0.5% —
 * their page updates only a few times daily, so small drift is expected.
 *
 * Run: npm run calibrate
 */
import { fetchFxRates, fetchSpotUsdOz, gramPrice, type Carat } from "../src/lib/prices";

const TOLERANCE_PCT = 0.5;

async function siteAedPrices(): Promise<Partial<Record<Carat, number>>> {
  const r = await fetch("https://uaegoldprices.com", {
    headers: { "User-Agent": "Mozilla/5.0 (calibration check)" },
  });
  if (!r.ok) throw new Error(`uaegoldprices.com ${r.status}`);
  const html = await r.text();

  // Prices appear as an AED/USD pair after each "عيار NN" label.
  const out: Partial<Record<Carat, number>> = {};
  for (const carat of ["24", "22", "21", "18"] as Carat[]) {
    const m = html.match(new RegExp(`عيار ${carat}[\\s\\S]{0,300}?(\\d{2,4}\\.\\d{1,2})`));
    if (m) out[carat] = Number(m[1]);
  }
  return out;
}

async function main() {
  const [spot, fx, site] = await Promise.all([fetchSpotUsdOz(), fetchFxRates(), siteAedPrices()]);
  const aed = fx.AED;
  if (!aed) throw new Error("No AED rate");

  let failed = false;
  for (const carat of ["24", "22", "21", "18"] as Carat[]) {
    const ours = gramPrice(spot, aed, carat);
    const theirs = site[carat];
    if (theirs === undefined) {
      console.log(`${carat}k: site price not found (page layout may have changed)`);
      failed = true;
      continue;
    }
    const diffPct = (Math.abs(ours - theirs) / theirs) * 100;
    const ok = diffPct <= TOLERANCE_PCT;
    if (!ok) failed = true;
    console.log(
      `${carat}k: ours ${ours.toFixed(2)} AED vs site ${theirs.toFixed(2)} AED — ` +
        `${diffPct.toFixed(2)}% ${ok ? "OK" : `EXCEEDS ${TOLERANCE_PCT}%`}`,
    );
  }
  if (failed) process.exit(1);
  console.log("Calibration passed.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
