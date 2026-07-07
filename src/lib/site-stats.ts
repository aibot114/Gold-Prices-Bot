import {
  type DisplayPayload,
  type DailyBucket,
  calibratedGramPrice,
} from "./prices";

export interface SiteStats {
  avg30Pct: number | null;
  cheapestDay: string | null;
  cheapestDayPrice: number | null;
}

export interface SparkPoint {
  date: string;
  price: number;
}

export function computeStats(
  payload: DisplayPayload,
  history: DailyBucket[],
  premium: number,
  lang: "ar" | "en",
): { stats: SiteStats; sparkline: SparkPoint[] } {
  const aedData = payload.byCurrency.AED;

  const calPrice = (spotUsdOz: number, aed: number) =>
    calibratedGramPrice(spotUsdOz, aed, "24", premium, aed);

  const sparkline = history.map((b) => ({
    date: b.date,
    price: calPrice(b.spotUsdOz, b.fxRates.AED ?? 3.6725),
  }));

  let avg30Pct: number | null = null;
  if (history.length >= 5 && aedData) {
    const avg =
      history.reduce(
        (s, b) => s + calPrice(b.spotUsdOz, b.fxRates.AED ?? 3.6725),
        0,
      ) / history.length;
    const current24k =
      aedData.rows.find((r) => r.carat === "24")?.perGram ?? 0;
    if (avg > 0) avg30Pct = ((current24k - avg) / avg) * 100;
  }

  let cheapestDay: string | null = null;
  let cheapestDayPrice: number | null = null;
  const last7 = history.slice(-7);
  if (last7.length >= 3) {
    let minPrice = Infinity;
    for (const b of last7) {
      const p = calPrice(b.spotUsdOz, b.fxRates.AED ?? 3.6725);
      if (p < minPrice) {
        minPrice = p;
        cheapestDay = new Date(b.date + "T00:00:00+04:00").toLocaleDateString(
          lang === "ar" ? "ar-AE-u-nu-latn" : "en-US",
          { weekday: "long", timeZone: "Asia/Dubai" },
        );
        cheapestDayPrice = p;
      }
    }
  }

  return { stats: { avg30Pct, cheapestDay, cheapestDayPrice }, sparkline };
}
