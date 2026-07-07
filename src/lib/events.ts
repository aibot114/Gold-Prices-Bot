import { getDb } from "./db";
import { events } from "./db/schema";

export type EventType =
  | "menu_shown"
  | "prices_viewed"
  | "currency_changed"
  | "shops_searched"
  | "language_set"
  | "send_failed"
  | "free_text"
  | "daily_pack_failed";

interface LogEventInput {
  userId: number;
  type: EventType;
  currency?: string;
  language?: string;
  lat?: number;
  lng?: number;
  text?: string;
}

/** Best-effort city+country from coarse coordinates (free OSM Nominatim). */
async function reverseGeo(lat: number, lng: number): Promise<{ area: string | null; city: string | null; country: string | null }> {
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=12&accept-language=en`,
      {
        headers: { "User-Agent": "gold-prices-bot/1.0" },
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!r.ok) return { area: null, city: null, country: null };
    const j = await r.json();
    const a = j.address ?? {};
    return {
      area: a.suburb ?? a.city_district ?? a.neighbourhood ?? null,
      city: a.city ?? a.town ?? a.state ?? null,
      country: a.country ?? null,
    };
  } catch {
    return { area: null, city: null, country: null };
  }
}

export async function logEvent(input: LogEventInput): Promise<void> {
  try {
    // Coarse location only (~1km); exact GPS is never stored.
    const lat = input.lat !== undefined ? Math.round(input.lat * 100) / 100 : undefined;
    const lng = input.lng !== undefined ? Math.round(input.lng * 100) / 100 : undefined;
    const geo = lat !== undefined && lng !== undefined ? await reverseGeo(lat, lng) : { area: null, city: null, country: null };

    await getDb()
      .insert(events)
      .values({
        userId: input.userId,
        eventType: input.type,
        currency: input.currency,
        language: input.language,
        areaLat: lat !== undefined ? String(lat) : undefined,
        areaLng: lng !== undefined ? String(lng) : undefined,
        areaLabel: geo.area,
        areaCity: geo.city,
        areaCountry: geo.country,
        messageText: input.text,
      });
  } catch (e) {
    console.error("logEvent failed", e);
  }
}
