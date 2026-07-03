import { desc, lte } from "drizzle-orm";
import { getDb } from "./db";
import { priceSnapshots } from "./db/schema";

export const GRAMS_PER_TROY_OZ = 31.1035;

export const CARAT_RATIOS = {
  "24": 1,
  "22": 22 / 24,
  "21": 21 / 24,
  "18": 18 / 24,
} as const;

export type Carat = keyof typeof CARAT_RATIOS;

const FRESH_MS = 5 * 60 * 1000;

/** Price of one gram of gold for a given carat in the target currency. */
export function gramPrice(spotUsdOz: number, usdToTarget: number, carat: Carat): number {
  return (spotUsdOz / GRAMS_PER_TROY_OZ) * CARAT_RATIOS[carat] * usdToTarget;
}

export interface Snapshot {
  spotUsdOz: number;
  fxRates: Record<string, number>;
  fetchedAt: Date;
}

export interface PriceContext {
  current: Snapshot;
  dayAgo: Snapshot | null;
  /** True when upstream fetch failed and we served an old snapshot. */
  stale: boolean;
}

export async function fetchSpotUsdOz(): Promise<number> {
  try {
    const r = await fetch("https://api.gold-api.com/price/XAU", {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!r.ok) throw new Error(`gold-api ${r.status}`);
    const j = await r.json();
    if (typeof j.price === "number" && j.price > 0) return j.price;
    throw new Error("gold-api bad payload");
  } catch {
    const r = await fetch(
      "https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD",
      { signal: AbortSignal.timeout(8000), cache: "no-store" },
    );
    if (!r.ok) throw new Error(`swissquote ${r.status}`);
    const j = await r.json();
    const bid = j?.[0]?.spreadProfilePrices?.[0]?.bid;
    if (typeof bid === "number" && bid > 0) return bid;
    throw new Error("swissquote bad payload");
  }
}

export async function fetchFxRates(): Promise<Record<string, number>> {
  const r = await fetch("https://open.er-api.com/v6/latest/USD", {
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`er-api ${r.status}`);
  const j = await r.json();
  if (j.result !== "success" || !j.rates) throw new Error("er-api bad payload");
  return j.rates;
}

function rowToSnapshot(row: {
  spotUsdOz: string;
  fxRates: Record<string, number>;
  fetchedAt: Date;
}): Snapshot {
  return {
    spotUsdOz: Number(row.spotUsdOz),
    fxRates: row.fxRates,
    fetchedAt: row.fetchedAt,
  };
}

/**
 * Lazy refresh: reuse the latest snapshot if under 5 minutes old, otherwise
 * fetch fresh spot + FX and store a new one. On upstream failure, serve the
 * old snapshot and flag it stale. Also returns the snapshot nearest 24h ago
 * for the change indicator.
 */
export async function getPriceContext(): Promise<PriceContext> {
  const db = getDb();

  const [latest] = await db
    .select()
    .from(priceSnapshots)
    .orderBy(desc(priceSnapshots.fetchedAt))
    .limit(1);

  let current: Snapshot | null = null;
  let stale = false;

  if (latest && Date.now() - latest.fetchedAt.getTime() < FRESH_MS) {
    current = rowToSnapshot(latest);
  } else {
    try {
      const [spotUsdOz, fxRates] = await Promise.all([fetchSpotUsdOz(), fetchFxRates()]);
      const [inserted] = await db
        .insert(priceSnapshots)
        .values({ spotUsdOz: String(spotUsdOz), fxRates })
        .returning();
      current = rowToSnapshot(inserted);
    } catch {
      if (!latest) throw new Error("No price data available");
      current = rowToSnapshot(latest);
      stale = true;
    }
  }

  const dayAgoCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [dayAgoRow] = await db
    .select()
    .from(priceSnapshots)
    .where(lte(priceSnapshots.fetchedAt, dayAgoCutoff))
    .orderBy(desc(priceSnapshots.fetchedAt))
    .limit(1);

  return { current, dayAgo: dayAgoRow ? rowToSnapshot(dayAgoRow) : null, stale };
}

export interface PriceChange {
  /** Percentage change, e.g. 0.5 means +0.5% */
  pct: number;
  /** Absolute change of the 24k gram price in the target currency */
  abs24k: number;
}

export function priceChange(
  current: Snapshot,
  dayAgo: Snapshot,
  currency: string,
): PriceChange | null {
  const fxNow = current.fxRates[currency];
  const fxThen = dayAgo.fxRates[currency];
  if (!fxNow || !fxThen) return null;
  const now = gramPrice(current.spotUsdOz, fxNow, "24");
  const then = gramPrice(dayAgo.spotUsdOz, fxThen, "24");
  if (then <= 0) return null;
  return { pct: ((now - then) / then) * 100, abs24k: now - then };
}
