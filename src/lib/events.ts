import { getDb } from "./db";
import { events } from "./db/schema";

export type EventType =
  | "menu_shown"
  | "prices_viewed"
  | "currency_changed"
  | "shops_searched"
  | "language_set";

interface LogEventInput {
  userId: number;
  type: EventType;
  currency?: string;
  language?: string;
  lat?: number;
  lng?: number;
}

/** Best-effort city label from coarse coordinates (free OSM Nominatim). */
async function areaLabel(lat: number, lng: number): Promise<string | null> {
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=12&accept-language=en`,
      {
        headers: { "User-Agent": "gold-prices-bot/1.0" },
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!r.ok) return null;
    const j = await r.json();
    const a = j.address ?? {};
    return a.suburb ?? a.city_district ?? a.city ?? a.town ?? a.state ?? null;
  } catch {
    return null;
  }
}

export async function logEvent(input: LogEventInput): Promise<void> {
  try {
    // Coarse location only (~1km); exact GPS is never stored.
    const lat = input.lat !== undefined ? Math.round(input.lat * 100) / 100 : undefined;
    const lng = input.lng !== undefined ? Math.round(input.lng * 100) / 100 : undefined;
    const label = lat !== undefined && lng !== undefined ? await areaLabel(lat, lng) : null;

    await getDb()
      .insert(events)
      .values({
        userId: input.userId,
        eventType: input.type,
        currency: input.currency,
        language: input.language,
        areaLat: lat !== undefined ? String(lat) : undefined,
        areaLng: lng !== undefined ? String(lng) : undefined,
        areaLabel: label,
      });
  } catch (e) {
    console.error("logEvent failed", e);
  }
}
