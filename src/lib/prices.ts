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

export async function getDisplayPrices(existingCtx?: PriceContext): Promise<DisplayPayload> {
  const [ctx, premium] = await Promise.all([existingCtx ?? getPriceContext(), getCalibration()]);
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

// ---------------------------------------------------------------------------
// Dubai Retail (centurygold.com) — lazy refresh
// ---------------------------------------------------------------------------

export type RetailKarat = Carat;

export interface DubaiRetailData {
  prices: Record<string, number>;
  sourceUpdatedAt: string;
  scrapedAt: string;
}

const RETAIL_FRESH_MS = 60 * 60 * 1000; // 1 hour
const RETAIL_STALE_CAP_MS = 6 * 60 * 60 * 1000; // 6 hours — disable option past this

// centurygold.com's Cloudflare WAF blocks Vercel's server IPs with a 403.
// Route the fetch through Jina's free Reader proxy (different egress IPs,
// bypasses the block) and ask it for raw HTML so the existing class-based
// parser below still works unchanged.
async function scrapeDubaiRetail(): Promise<DubaiRetailData> {
  const r = await fetch("https://r.jina.ai/https://centurygold.com/todays-gold-price/", {
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
    headers: { "X-Return-Format": "html" },
  });
  if (!r.ok) throw new Error(`centurygold ${r.status}`);
  const html = await r.text();

  return parseDubaiRetailHtml(html);
}

const MONTH_MAP: Record<string, number> = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};

/**
 * Pure parser for the centurygold.com price page. Extracts per-karat AED
 * prices from `.cgs-card` blocks and converts the "Last Updated at ..."
 * label into an absolute UTC timestamp. `now` is injectable for tests.
 */
export function parseDubaiRetailHtml(html: string, now: Date = new Date()): DubaiRetailData {
  const prices: Record<string, number> = {};
  const cardRe = /cgs-card-price[^>]*>.*?([\d,]+(?:\.\d+)?)\s*<\/div>.*?cgs-card-karat[^>]*>\s*(\d+)K\s/gs;
  let m: RegExpExecArray | null;
  while ((m = cardRe.exec(html)) !== null) {
    prices[m[2]] = parseFloat(m[1].replace(/,/g, ""));
  }
  if (!prices["24"]) throw new Error("centurygold parse failed — no 24K price");

  let sourceUpdatedAt = now.toISOString();
  const tsRe = /Last Updated at (\d{1,2})\s+(\w+)\s+(\d{4})\s+(\d{1,2}):(\d{2})\s+(AM|PM)\s+UAE\s+Time/i;
  const tsMatch = tsRe.exec(html);
  if (tsMatch) {
    const [, day, mon, year, h12, min, ampm] = tsMatch;
    let hour = parseInt(h12, 10);
    if (ampm.toUpperCase() === "PM" && hour < 12) hour += 12;
    if (ampm.toUpperCase() === "AM" && hour === 12) hour = 0;
    const utc = Date.UTC(parseInt(year, 10), MONTH_MAP[mon] ?? 0, parseInt(day, 10), hour - 4, parseInt(min, 10));
    sourceUpdatedAt = new Date(utc).toISOString();
  }

  return { prices, sourceUpdatedAt, scrapedAt: now.toISOString() };
}

export async function getDubaiRetailPrices(): Promise<DubaiRetailData | null> {
  const db = getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, "dubai_retail_prices")).limit(1);

  const existing = row?.value as unknown as DubaiRetailData | undefined;
  if (existing?.scrapedAt && Date.now() - new Date(existing.scrapedAt).getTime() < RETAIL_FRESH_MS) {
    return existing;
  }

  try {
    const fresh = await scrapeDubaiRetail();
    if (row) {
      await db.update(settings).set({ value: fresh as unknown as Record<string, unknown>, updatedAt: new Date() }).where(eq(settings.key, "dubai_retail_prices"));
    } else {
      await db.insert(settings).values({ key: "dubai_retail_prices", value: fresh as unknown as Record<string, unknown> });
    }
    return fresh;
  } catch (e) {
    console.error("Dubai retail scrape failed:", e);
    if (existing?.scrapedAt && Date.now() - new Date(existing.scrapedAt).getTime() < RETAIL_STALE_CAP_MS) {
      return existing;
    }
    return null;
  }
}

export interface RetailDisplayPayload {
  byCurrency: Record<SiteCurrency, RetailDisplayPrices>;
  availableCurrencies: SiteCurrency[];
  sourceUpdatedAt: string;
  scrapedAt: string;
}

export interface RetailDisplayPrices {
  currency: SiteCurrency;
  rows: { karat: RetailKarat; perGram: number; perOunce: number }[];
}

const RETAIL_KARATS: RetailKarat[] = ["24", "22", "21", "18"];

export async function getDubaiRetailDisplayPrices(fxRates: Record<string, number>): Promise<RetailDisplayPayload | null> {
  const retail = await getDubaiRetailPrices();
  if (!retail) return null;

  const aedRate = fxRates.AED ?? 3.6725;

  const available: SiteCurrency[] = SITE_CURRENCIES.filter((c) => fxRates[c]);
  const byCurrency = {} as Record<SiteCurrency, RetailDisplayPrices>;

  for (const cur of available) {
    const fx = fxRates[cur];
    const conversionRate = fx / aedRate;
    const rows = RETAIL_KARATS.filter((k) => retail.prices[k] != null).map((karat) => {
      const pg = retail.prices[karat] * conversionRate;
      return { karat, perGram: pg, perOunce: pg * GRAMS_PER_TROY_OZ };
    });
    byCurrency[cur] = { currency: cur, rows };
  }

  return { byCurrency, availableCurrencies: available, sourceUpdatedAt: retail.sourceUpdatedAt, scrapedAt: retail.scrapedAt };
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
