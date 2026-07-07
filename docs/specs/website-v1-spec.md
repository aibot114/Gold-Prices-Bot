# Gold24Price website v1 — spec

Approved 2026-07-05 after brainstorming. The website is the public homepage of THIS repo
(gold24price.com), replacing the placeholder `src/app/page.tsx`. One shared price source
with the bot is therefore automatic.

## Goal

Primary conversion: WhatsApp Channel follows. The Channel CTA is the ONLY primary action
on the page. Bot is secondary (quiet text row), share is tertiary (header icon).
Never predictions or trading advice — context is framed as savings only.

## Decisions log

| Decision | Choice |
|---|---|
| Where it lives | Inside this repo, as `/` of gold24price.com |
| Language | Arabic-first RTL at `/`, English at `/en` (Arabic SEO is the competitive play) |
| Style | "Paper and foil": light paper editorial, charcoal ink, gold accents |
| CTA color | WhatsApp green `#25D366` — the one bright element on the page |
| Daily pack | Cron → bot DMs owner the price image + Arabic caption; owner forwards to Channel |
| Calibration | `settings` DB row edited in `/admin`, applied in shared price code — no redeploy |
| Digits | Western/Latin digits always, including inside Arabic text |

## Design system

Colors:
- Paper card `#F5F0E4`, card border `#D9CDAD`, secondary card border `#E2D8BE`
- Charcoal ink `#231F14`, muted `#6B6353` / `#8A7F63` / `#9A8F73`
- Gold on charcoal `#E6C34A`, gold on paper `#C9A227`
- CTA green `#25D366` with text `#06301B`
- Up: `#146B3A` on `#DDF3E4`. Down: `#A32D2D` on `#F7E0DD`
- Paper grain: subtle SVG feTurbulence noise overlay (data URI, ~3% opacity) on card surfaces

Type:
- Noto Naskh Arabic 500 — Arabic headings (the "سعر الذهب اليوم" kicker)
- Noto Sans Arabic 400/500 — Arabic UI text
- Playfair Display 500 — all Latin digits (hero price 58px) + `gold24price` wordmark
- `font-display: swap`; tabular alignment matters only in context cards (`font-variant-numeric: tabular-nums`)

Key components (per approved comp `gold24price_minimal_hero_v2`):
- Hero card: kicker + currency/unit chip → price block (58px serif + "درهم للجرام · عيار N")
  with change badge + 56px dotted sparkline bottom-aligned to price → karat coins → timestamp
  → full-width green CTA (≥48px tall)
- Karat coins: 54px circles, serif number + "قيراط" caption inside; active = charcoal bg,
  gold number; inactive = hairline border
- Currency/unit picker: single chip "درهم · جرام" opens a bottom sheet (6 currencies:
  AED default, USD, INR, PKR, EGP, PHP × gram/ounce)
- Trend chart: dotted gold line, small card, not in hero

## Page structure

1. Header — wordmark, `EN` toggle (links `/en`), share icon (Web Share API, clipboard fallback)
2. Hero card (above)
3. Context strip — two cards: "مقابل متوسط 30 يوم" (savings framing, e.g. "أقل بـ 1.1%")
   and "أرخص يوم هذا الأسبوع"
4. Trend card — last 30 daily closes; label says "آخر N يوم" until 30 days accumulate
5. Bot row — quiet text link "تفضّل المحادثة؟ جرّب البوت" → wa.me
6. FAQ — 4–5 questions (why it differs from shop boards, update frequency, what 21k means,
   gram vs ounce) as accordion, with FAQPage JSON-LD
7. Footer — source note + link, disclaimer (استرشادية، لا ننشر توصيات), privacy, timestamp

## Architecture

Routes (all in this repo):
- `/` — Arabic RTL, server-rendered, revalidated ~every 5 min (matches snapshot freshness)
- `/en` — English LTR twin
- `/api/og/price-card` — `@vercel/og` share/daily-pack image in the brand design
  (params: karat, currency); also the page's `og:image`
- `/api/cron/daily-pack` — NEW cron `0 4 * * *` (08:00 UAE) in `vercel.json`
- `/admin` — add calibration editor field

Data changes:
- NEW `settings` table: `key text PK, value jsonb, updated_at`. Row `calibration`:
  `{ premiumAedPerGram: number }` (default 0). v1 applies one flat premium per gram to all
  karats, converted to other currencies via the snapshot's FX rates.
- NEW shared helper (e.g. `getDisplayPrices()` in `src/lib/prices.ts`): wraps existing
  `getPriceContext()` + applies calibration + returns per-karat/per-currency figures.
  Both the site pages AND the bot router use it — this is the "same price" guarantee.
- 30-day stats: last snapshot per calendar day (Asia/Dubai) from `price_snapshots`;
  average over available days (≤30), cheapest day over last 7.

Client behavior: karat/currency/unit switching is client-side over a server-embedded
payload of all precomputed combinations — no client fetch, price visible to crawlers.

Daily pack flow: cron → build og-image URL → NEW `sendImage(to, imageUrl, caption)` in
`src/lib/whatsapp.ts` (Cloud API image-by-link) → DM to `OWNER_WA_PHONE` with Arabic
caption (all 4 karats in AED, 24h change, Channel link, Western digits). On send failure
after the existing retry: log `daily_pack_failed` event (visible in admin).

Env additions: `OWNER_WA_PHONE`, `NEXT_PUBLIC_CHANNEL_URL`, `NEXT_PUBLIC_BOT_URL`.

## SEO (Arabic-first)

- `lang="ar" dir="rtl"` at root; hreflang alternates ar ↔ en
- Server-rendered price in the HTML; target queries like "سعر الذهب اليوم في الامارات"
  and karat variants in title/description/FAQ copy
- JSON-LD: FAQPage + WebSite; `og:image` from the price-card endpoint
- Minimal JS, fonts swapped, no CLS around the hero number (reserve space)

## Error handling

- Feed down → existing stale path serves last snapshot; page shows its REAL timestamp,
  plus a subtle delayed-price hint when older than 2 hours. Never blank, never fake-fresh.
- No ~24h-ago snapshot → hide the change badge entirely (never show 0%).
- History < 5 days → hide the 30-day card; < 7 days → hide cheapest-day card.
- Currency missing from FX payload → drop it from the picker.
- No `calibration` row → premium 0.

## Testing

- Unit: calibration math (premium scales to currencies, 0 = today's behavior);
  daily bucketing in Asia/Dubai; 30-day average + cheapest-day; caption formatting
  keeps Western digits inside Arabic text.
- Existing 13 bot tests must keep passing with premium 0 (no behavior change).
- Smoke: `/` renders from a stale snapshot; og endpoint returns 200 image; RTL layout.
- Manual before launch: Lighthouse mobile, real WhatsApp share preview, daily-pack DM
  received and forwarded to Channel end-to-end.

## Out of scope v1

Price alerts, per-karat SEO landing pages, other countries, dark mode (paper style is
deliberately light), user accounts.
