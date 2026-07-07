import {
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  waPhone: text("wa_phone").notNull().unique(),
  name: text("name"),
  language: text("language").notNull().default("en"),
  currency: text("currency").notNull().default("AED"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  lastPromptType: text("last_prompt_type"),
});

export const events = pgTable(
  "events",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    eventType: text("event_type").notNull(),
    currency: text("currency"),
    language: text("language"),
    // Coarse location only: rounded to 2 decimals (~1km). Exact GPS is never stored.
    areaLat: numeric("area_lat", { precision: 5, scale: 2 }),
    areaLng: numeric("area_lng", { precision: 5, scale: 2 }),
    messageText: text("message_text"),
    areaLabel: text("area_label"),
    areaCity: text("area_city"),
    areaCountry: text("area_country"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("events_created_at_idx").on(t.createdAt), index("events_type_idx").on(t.eventType)],
);

export const priceSnapshots = pgTable(
  "price_snapshots",
  {
    id: serial("id").primaryKey(),
    spotUsdOz: numeric("spot_usd_oz", { precision: 12, scale: 4 }).notNull(),
    fxRates: jsonb("fx_rates").$type<Record<string, number>>().notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("price_snapshots_fetched_at_idx").on(t.fetchedAt)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Meta retries webhook deliveries; store processed message ids to dedupe.
export const processedMessages = pgTable("processed_messages", {
  waMessageId: text("wa_message_id").primaryKey(),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
});
