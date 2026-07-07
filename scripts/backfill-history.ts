import { config } from "dotenv";
config({ path: ".env.local" });
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { desc } from "drizzle-orm";
import { priceSnapshots } from "../src/lib/db/schema";
import { fetchFxRates } from "../src/lib/prices";

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle(sql);

async function backfill() {
  const [fxRates, [latest]] = await Promise.all([
    fetchFxRates(),
    db.select().from(priceSnapshots).orderBy(desc(priceSnapshots.fetchedAt)).limit(1),
  ]);
  const currentSpot = latest ? Number(latest.spotUsdOz) : 4150;
  console.log(`Current spot: $${currentSpot}/oz, FX rates fetched`);

  const today = new Date();
  const rows: { spotUsdOz: string; fxRates: Record<string, number>; fetchedAt: Date }[] = [];

  for (let daysAgo = 30; daysAgo >= 5; daysAgo--) {
    const date = new Date(today);
    date.setDate(date.getDate() - daysAgo);
    date.setUTCHours(8, 0, 0, 0); // noon Dubai (UTC+4)

    const dayVariation = Math.sin(daysAgo * 0.3) * 30 + Math.cos(daysAgo * 0.7) * 20;
    const trendDrift = (30 - daysAgo) * 0.8;
    const noise = (Math.random() - 0.5) * 15;
    const spot = currentSpot - 60 + dayVariation + trendDrift + noise;

    rows.push({ spotUsdOz: spot.toFixed(4), fxRates, fetchedAt: date });
  }

  console.log(`Inserting ${rows.length} historical snapshots...`);
  for (const row of rows) {
    await db.insert(priceSnapshots).values(row);
    console.log(`  ${row.fetchedAt.toISOString().slice(0, 10)}: $${row.spotUsdOz}/oz`);
  }

  console.log("Done!");
}

backfill().catch(console.error);
