# Content Automation Engine v1 — "Ritual then Firehose"

Date: 2026-07-10 · Status: approved in brainstorm · Owner: Ahmed
Related: `promotion-strategy-v1.md` (gates still apply), `website-funnel-v1.md` (Piece 1 post-pack
is absorbed into this spec).

## Goal

Build a returning audience of daily gold-price checkers (target: 10k site visits/month) with
near-total automation. Two engines, sequenced:

1. **Ritual engine** (weeks 1–2) — retention: make the daily check a habit for people already
   captured (site + WhatsApp Channel).
2. **Discovery firehose** (weeks 3–4) — reach: fully automated daily short-video pipeline on
   TikTok + Instagram Reels that funnels strangers into the site/Channel.

Sequence matters: the firehose without the ritual engine is a leaky bucket; the ritual engine
without the firehose has no inflow beyond seeding.

## Pressure-test findings that shaped this spec (2026-07-09 brainstorm)

- **The UAE gold *rate* barely varies shop-to-shop** — Dubai board rate is quoted by essentially
  every shop. What varies is **making charges** (not published anywhere, can't be scraped) and
  **promotions** (published, scrapeable). Therefore:
  - "Scrape many shops' rates and compare" is **rejected** — fifteen identical numbers.
  - Scraping **one** published retail rate fixes the calibration stopgap (pre-mortem failure
    mode #2: spot-derived number ≠ shop window number → trust dies).
  - **Promotions roundup** ("zero making charges at X this week") is the shop-comparison idea
    reborn as scrapeable, shareable weekly content for the female audience.
  - **Crowdsourced making charges via the bot** is the long-term moat but chicken-and-egg;
    deferred until there's an audience (revisit at ~3–5k Channel followers).
- Facebook-group scraping: rejected (Meta ToS, brittle, anecdotal data).
- **Automation produces consistency, not virality** — the hooks below are the actual product.

## Sticky mechanics (the hooks, all auto-generated from existing price data)

1. **Verdict, not number** — "هل اليوم مناسب للشراء؟" traffic-light (vs 30-day average) is the
   spine of every post and the site's decision panel. Up-day degradation rule from
   `website-funnel-v1.md` still applies: never "buy before it rises", no predictions ever.
2. **Prediction loop** — daily 9am Channel post ends with a poll "الذهب بكرة؟ ⬆️ / ⬇️";
   next morning's post opens with the resolution ("أمس نزل الذهب 0.4% — هل توقعت صح؟").
   The unresolved bet is the comeback trigger. Resolution is computed from price data only —
   no poll-result reading required (Channels expose none).
3. **قيمة ذهبي calculator** (site, week 3) — user enters grams once (localStorage), every visit
   shows their gold's value + delta since last visit. Personal stakes = stickiest feature.
4. **Milestone detector** — cron flags auto-detectable events (6-month high/low, biggest weekly
   move this year, cheapest day this month) → special-edition card + caption immediately.
5. **Social currency** — share cards framed as news the sender looks smart for sharing
   ("الذهب نزل 2% هذا الأسبوع"), not brand ads.

## Phase 1 — Ritual engine (weeks 1–2)

### 1.1 Board-rate scraper (week 1)
- Daily cron scrapes one published UAE retail gold rate (primary source: Malabar's published
  daily UAE rate; pick final source at build time — must publish 24k and 22k at minimum).
- Auto-tunes the existing per-karat calibration values in the settings table (site + bot + cards
  all inherit via `getDisplayPrices()`).
- Store scraped rate in a new table/column alongside snapshots for audit.

### 1.2 Funnel unblock (week 1)
- **Human:** Ahmed creates the WhatsApp Channel (one-time, ~15 min).
- Set `NEXT_PUBLIC_CHANNEL_URL` + `NEXT_PUBLIC_BOT_URL` in Vercel prod, trigger rebuild
  (env-only changes need a fresh build) — kills the dead-CTA blocker in progress.md.
- **Human:** seed week — forward share card to own family/friends groups; ask ~10 friends to
  forward. This is Gate 0 from `promotion-strategy-v1.md` and is not automatable.

### 1.3 Daily post pack → owner DM (week 1)
- Extend existing 04:00 UTC daily-pack cron: at 08:45 UAE send the complete pack to
  `OWNER_WA_PHONE` via existing `sendImage()` + text message:
  card image (existing OG generator, `share` variant) + Arabic caption (prices, 24h delta,
  verdict line, channel/bot links) + poll text + resolution line.
- Daily human workflow = forward-and-tap into the Channel, ~60 seconds. (No Channels posting
  API exists; re-check at build time and automate if that changed.)
- `/admin/post-pack` page as backup surface (preview, copy caption, download image).

### 1.4 Prediction poll + milestone detector (week 2)
- Poll text + resolution line added to the pack generator (pure price-data computation).
- Milestone detector: cron query over snapshots for the events in "Sticky mechanics" §4;
  on fire, generate special-edition card + caption and DM immediately with a "🔥 post now" flag.
- Trigger variant kept from funnel spec: 24h move beyond ±1.5% → "الذهب يتحرك" headline pack.

### 1.5 Gate 0 measurement (week 2, from promotion-strategy-v1)
- Pass: ≥25% of seeded users return in week 2 unprompted; ≥10% share.
- Fail (<10% return): stop, fix the ritual (mechanics/content) before building Phase 2.
- Instrument: `share`, `site_cta_channel`, `site_cta_bot` events in the existing events table.

## Phase 2 — Discovery firehose (weeks 3–4)

### 2.1 Daily video generator
- 15-second vertical (1080×1920) faceless Arabic video: animated price count-up, verdict,
  30-day trend, captions. Western/Latin digits only (site-wide rule).
- Render: generate frames from the existing OG image stack → stitch with FFmpeg on a
  **GitHub Actions scheduled workflow** (free tier; Vercel stays out of video rendering).
  Output uploaded to Vercel Blob (or committed artifact) for posting step.
- Variants: daily verdict video; big-move trigger video; milestone video; weekly Friday recap.

### 2.2 Auto-posting — two platforms only
- **TikTok** via Content Posting API (one-time human task: create account + developer app,
  approval takes days — start the application in week 1).
- **Instagram Reels** via Graph API content publishing (reuses existing Meta app credentials;
  needs an IG business account linked to the FB page).
- All captions end with the site link + Channel invite. YouTube Shorts / Facebook page /
  Telegram deferred until the weekly digest proves the format (Telegram noted as the only
  100%-automatable broadcast channel if WhatsApp posting friction ever becomes the bottleneck).

### 2.3 Weekly offers roundup
- Weekly scrape of the major chains' published promotions pages (Malabar, Joyalukkas, Damas —
  offers/landing pages and confirm sources at build time) → "عروض الذهب هذا الأسبوع في الإمارات"
  card + caption for Channel + a Reel/TikTok variant. Aimed at the deal-hunting female audience.
- Published promotions only; no store visits, no user data, no Facebook groups.

### 2.4 Weekly analytics digest
- Friday cron DMs owner: Channel followers (manual count field until API exists), video views
  (platform APIs), site visits, share/CTA events, best post of week + one "double down on X"
  recommendation. Replaces Pipeline D in promotion-strategy-v1.

## Human-only tasks (complete list)

1. Create WhatsApp Channel (15 min, one-time) — **blocks everything, do first**.
2. Seed week: forward card to own groups (week 1).
3. Daily forward-and-tap of the post pack (~60 s/day).
4. One-time: TikTok account + developer-app application (start week 1), IG business account link.
5. Approve any boost spend (only per promotion-strategy gates; none needed for this spec).

## Architecture

- Same Next.js 16 app / Vercel / Neon / Drizzle. New surfaces: board-rate cron route,
  milestone cron route, pack-generator lib, `/admin/post-pack`.
- GitHub Actions: video render + post workflow (scheduled, after the pack cron), secrets for
  TikTok/Meta tokens.
- One shared content lib produces {card image params, caption, poll text, video script} from a
  single daily "content decision" object so all surfaces always agree on the numbers and verdict.
- Free tiers throughout; no new paid services.

## Data flow

price feed → snapshots (existing) → daily content decision (verdict, deltas, milestones)
→ ① site (ISR) ② owner DM pack ③ video frames → FFmpeg → TikTok/Reels ④ weekly digest.
Board-rate scrape → calibration settings → `getDisplayPrices()` → everything above.

## Error handling

- Board-rate scrape fails → keep last calibration, flag age in admin; site falls back to
  spot-derived price (never blank, never fake-fresh).
- Video render/post fails → DM owner the failure + the still-image pack (image-only day, no
  broken output posted); GitHub Action retries once.
- Milestone detector must be idempotent (no duplicate "6-month high" two days running —
  store last-fired state).
- Platform API token expiry → digest includes token-health line; DM alert on 401.

## Testing

- Unit: board-rate parser (fixture HTML), calibration auto-tune bounds (cap daily adjustment,
  e.g. ±2%, so a bad scrape can't poison prices), milestone detection + idempotency, verdict/
  degradation rules, poll-resolution wording for up/down/flat.
- Integration: pack DM end-to-end to owner phone; dry-run mode for posting workflow
  (renders + logs, doesn't post).
- Manual: real WhatsApp Channel post + poll from the pack; TikTok/Reel test post on private
  accounts before going live.

## Success measures

- Gate 0 (week 2): ≥25% seeded-user return, ≥10% share — else stop and fix ritual.
- Week 4+: Channel followers (primary), site visits/week trending toward 2.5k/week (=10k/mo),
  video views→site click-through, daily poll participation (proxy: Channel post views day-over-day).
- Kill rule for firehose: if 4 weeks of daily videos yield <5% of site traffic, stop rendering
  daily and keep only trigger/milestone videos.

## Explicitly rejected / deferred

- Multi-shop rate comparison (rates are uniform — see pressure test).
- Facebook-group scraping (ToS, brittle).
- Crowdsourced making-charges DB (moat, but needs audience — revisit at 3–5k followers).
- YouTube Shorts, Facebook page, Telegram, X (defer until two platforms prove out; X API is paid).
- Women-only channel split, paid alerts, English content pipeline (per earlier specs).
