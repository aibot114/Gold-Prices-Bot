/** Quick look at what the bot has stored. Run: npx tsx scripts/db-peek.ts */
import { config } from "dotenv";
config({ path: ".env.local" });
import { neon } from "@neondatabase/serverless";

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  console.log(
    "USERS:",
    JSON.stringify(await sql`SELECT id, wa_phone, name, language, currency FROM users`),
  );
  console.log(
    "EVENTS:",
    JSON.stringify(
      await sql`SELECT event_type, currency, language, area_label, area_city, area_country FROM events ORDER BY id`,
    ),
  );
  console.log(
    "SNAPSHOTS:",
    JSON.stringify(await sql`SELECT spot_usd_oz, fetched_at FROM price_snapshots ORDER BY id`),
  );
  console.log(
    "PROCESSED:",
    JSON.stringify(await sql`SELECT count(*) AS n FROM processed_messages`),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
