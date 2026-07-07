import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { getDb } from "./db";
import { priceSnapshots, settings } from "./db/schema";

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
  const dayAgoFloor = new Date(Date.now() - 36 * 60 * 60 * 1000);
  const [dayAgoRow] = await db
    .select()
    .from(priceSnapshots)
    .where(and(lte(priceSnapshots.fetchedAt, dayAgoCutoff), gte(priceSnapshots.fetchedAt, dayAgoFloor)))
    .orderBy(desc(priceSnapshots.fetchedAt))
    .limit(1);

  return { current, dayAgo: dayAgoRow ? rowToSnapshot(dayAgoRow) : null, stale };
}

export async function getCalibration(): Promise<number> {
  const db = getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, "calibration")).limit(1);
  if (!row) return 0;
  const val = row.value as { premiumAedPerGram?: number };
  return val.premiumAedPerGram ?? 0;
}

export function calibratedGramPrice(
  spotUsdOz: number,
  usdToTarget: number,
  carat: Carat,
  premiumAedPerGram: number,
  aedRate: number,
): number {
  const base = gramPrice(spotUsdOz, usdToTarget, carat);
  if (premiumAedPerGram === 0 || aedRate === 0) return base;
  const premiumInTarget = (premiumAedPerGram / aedRate) * usdToTarget;
  return base + premiumInTarget * CARAT_RATIOS[carat];
}

const SITE_CURRENCIES = ["AED", "USD", "INR", "PKR", "EGP", "PHP"] as const;
export type SiteCurrency = (typeof SITE_CURRENCIES)[number];

export interface DisplayPriceRow {
  carat: Carat;
  perGram: number;
  perOunce: number;
}

export interface DisplayPrices {
  currency: SiteCurrency;
  rows: DisplayPriceRow[];
  change: PriceChange | null;
  fetchedAt: Date;
  stale: boolean;
}

export interface DisplayPayload {
  byCurrency: Record<SiteCurrency, DisplayPrices>;
  availableCurrencies: SiteCurrency[];
}

export async function getDisplayPrices(): Promise<DisplayPayload> {
  const [ctx, premium] = await Promise.all([getPriceContext(), getCalibration()]);
  const { current, dayAgo, stale } = ctx;
  const aedRate = current.fxRates.AED ?? 3.6725;

  const available: SiteCurrency[] = SITE_CURRENCIES.filter((c) => current.fxRates[c]);
  const byCurrency = {} as Record<SiteCurrency, DisplayPrices>;

  for (const cur of available) {
    const fx = current.fxRates[cur];
    const rows: DisplayPriceRow[] = (["24", "22", "21", "18"] as Carat[]).map((carat) => {
      const pg = calibratedGramPrice(current.spotUsdOz, fx, carat, premium, aedRate);
      return { carat, perGram: pg, perOunce: pg * GRAMS_PER_TROY_OZ };
    });
    byCurrency[cur] = {
      currency: cur,
      rows,
      change: dayAgo ? priceChange(current, dayAgo, cur) : null,
      fetchedAt: current.fetchedAt,
      stale,
    };
  }

  return { byCurrency, availableCurrencies: available };
}

export interface DailyBucket {
  date: string; // YYYY-MM-DD in Asia/Dubai
  spotUsdOz: number;
  fxRates: Record<string, number>;
  fetchedAt: Date;
}

export async function getDailyHistory(days: number = 30): Promise<DailyBucket[]> {
  const db = getDb();
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await db
    .select()
    .from(priceSnapshots)
    .where(gte(priceSnapshots.fetchedAt, cutoff))
    .orderBy(desc(priceSnapshots.fetchedAt));

  const buckets = new Map<string, DailyBucket>();
  for (const row of rows) {
    const dubaiDate = new Date(row.fetchedAt.getTime() + 4 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    if (!buckets.has(dubaiDate)) {
      buckets.set(dubaiDate, {
        date: dubaiDate,
        spotUsdOz: Number(row.spotUsdOz),
        fxRates: row.fxRates,
        fetchedAt: row.fetchedAt,
      });
    }
  }

  return Array.from(buckets.values()).sort((a, b) => a.date.localeCompare(b.date));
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
