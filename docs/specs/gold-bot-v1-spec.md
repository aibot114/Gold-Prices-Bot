# Gold Prices WhatsApp Bot — v1 Specification

**Status:** Approved 2026-07-03
**Owner:** Ahmed (UAE-based; sales focus UAE + London connections)

## Product Summary

A WhatsApp bot that answers "what's gold worth right now" for any carat, in any
currency, plus a "gold shops near me" locator. Consumer utility builds a daily-habit
audience; aggregate usage insights and (later) sponsored listings monetize it.

## Core Decisions (locked during brainstorming)

| Decision | Choice | Rationale |
|---|---|---|
| Market | Global, AED/UAE as polished default | User is UAE-based; spot-based pricing is accurate for UAE retail |
| Price source | International spot (XAU/USD) + live FX conversion | Standard worldwide; Dubai published rates ≈ converted spot |
| Carats | 24k / 22k / 21k / 18k per gram | Derived from spot: ×1, ×0.9167, ×0.875, ×0.75; gram = spot ÷ 31.1035 |
| Shop locator | Google Places API only (v1) | Instant global coverage; own directory deferred to v1.1+ |
| Conversation | Menu-driven (buttons/lists), NO LLM in v1 | Fast, cheap, zero hallucination risk; LLM intent layer in v1.1 |
| Data monetization | Aggregate insights only — never raw phone/location resale | Legal (GDPR/UAE PDPL) + WhatsApp ToS compliance |
| WhatsApp access | Meta Business account exists; needs WhatsApp product + test number | Free test number for dev; real number at launch |

## Architecture

Single Next.js (App Router) app on Vercel:

- `POST /api/whatsapp/webhook` — Meta Cloud API webhook. Verify `X-Hub-Signature-256`;
  handle `GET` verification challenge. Routes inbound messages, sends replies via
  Cloud API (Graph API `messages` endpoint).
- **Price cron** (Vercel Cron, every 5 min) — fetch spot XAU/USD + FX rates once,
  write a `price_snapshots` row. All replies read the latest snapshot; users never
  trigger upstream API calls.
- **Neon Postgres** (Vercel Marketplace).
- `/admin` — password-protected dashboard (aggregate charts only).
- **Google Places API** — called only on user location share.

## Data Model

- `users` — wa_phone (required for messaging), name, language (en/ar), currency
  (default AED), created_at, last_seen_at
- `events` — user_id, event_type (prices_viewed | currency_changed | shops_searched |
  menu_shown | ...), currency, language, area (rounded/coarse location — never exact
  coordinates), created_at
- `price_snapshots` — spot_usd_oz, fx_rates (jsonb), fetched_at

Privacy rule: analytics layer reads aggregates only; exact coordinates are never stored.

## Conversation Flows (v1)

1. **Any unrecognized/first message** → welcome + buttons:
   📊 Today's Prices · 💱 Change Currency · 📍 Shops Near Me
2. **Today's Prices** → card: per-gram 24k/22k/21k/18k in user's currency, "as of HH:MM"
   timestamp, trust line: "Shop price = this rate + making charges + VAT".
3. **Change Currency** → WhatsApp list message: AED (default), USD, GBP, SAR, EGP, INR,
   EUR, others. Persisted on the user.
4. **Shops Near Me** → prompt for native WhatsApp location share → Places text/nearby
   search ("gold shop / jewellery") → top 5: name, rating, Google Maps link.
5. **Language** → EN + AR button sets; chosen once, persisted.

## Error Handling

- Price feed down → serve last snapshot with honest "as of" label.
- Places failure → friendly retry message.
- Unknown input → re-show main menu (never dead air).
- Webhook must return 200 fast; reply sending is fire-and-forget from Meta's perspective.

## Testing Strategy

- Unit: carat/gram/FX math; webhook signature verification.
- Integration: webhook payload fixtures (text message, button reply, list reply, location).
- E2E: manual via Meta test number before launch.

## Admin Dashboard (v1 metrics)

Users (total / new per day / active per day), messages per day, top currencies,
top languages, top carats, shop searches by area.

## External Services & Keys Needed

- Meta WhatsApp Cloud API: access token, phone number ID, webhook verify token, app secret
- Gold spot API (candidates: metals.dev, GoldAPI, MetalpriceAPI — pick by free-tier limits)
- FX rates API (may come bundled with the gold API)
- Google Places API key
- Neon Postgres (auto-provisioned via Vercel Marketplace)

## Explicitly Deferred (v1.1+ backlog, in order)

1. LLM free-text intent layer (routes into existing flows; never generates prices)
2. Daily price broadcast (opt-in, paid template messages) — retention engine
3. Price-drop alerts ("tell me when 21k < X")
4. Own shop directory + paid/featured listings — primary monetization
5. Shareable price card (viral loop) and gold weight calculator
6. Historical mini-trends ("this week ↑2.3%")
