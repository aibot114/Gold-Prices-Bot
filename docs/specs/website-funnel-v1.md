# Website + Channel Funnel v1 — Spec

Date: 2026-07-04 · Status: Piece 3 reset — rebuilding from scratch (see amendments) · Owner: Ahmed
Supersedes: the 7-page SEO site idea (rejected — over-built for the goal).
Related: `promotion-strategy-v1.md` (this spec promotes Pipeline A + Phase-0 items 1, 2, 5 into one build).

## Amendments — 2026-07-05 (Piece 3 build attempt, torn down)

A first and second pass at the homepage (dark bullion themes, v1 and v2/v3) were built and
reviewed live, then **fully deleted** — `src/app/page.tsx`, `layout.tsx`, `globals.css` were
reverted to the pre-website `create-next-app` baseline, `src/app/_components/`, `robots.ts`,
`sitemap.ts`, and `src/lib/rates.ts` (+ its test) were removed. **Bot code was untouched**
(`whatsapp.ts`, `router.ts`, `i18n.ts`, `events.ts`, the webhook route, admin dashboard, cron
snapshot route, `prices.ts` — confirmed via grep that nothing bot-side imported `rates.ts`).
Rebuilding the homepage from scratch with the corrected requirements below.

**What changed vs. the original Piece 3 assumptions:**

1. **Multi-karat is interactive, not static.** Showing only 21k (or 24k+21k) in the hero was
   rejected — needs a switcher (segmented control or equivalent) across 24/22/21/18k that a user
   taps/swipes through, with a "sick" but fast transition, not a plain static table.
2. **Currency + unit picker is in scope**, reversing the original "AED only" assumption. Chosen
   set: AED + top 5 expat currencies (USD, INR, PKR, EGP, PHP), plus a gram/ounce toggle.
3. **A 30-day line chart is required.** The original spec explicitly rejected chart libraries for
   v1 — that's overturned. Decision: build a **lightweight inline SVG line chart** (no charting
   dependency) fed by the existing `getDailyAverages()` snapshot data, not a library like
   recharts/visx, to keep bundle size down.
4. **Retail-accuracy trust line is required, right under the price.** A real shop phone-check on
   2026-07-05 quoted 24k at **496 AED/gram**; our uncalibrated derived number was ~493. The gap is
   expected (spot vs. retail board rate, shop markup) but reads as "wrong" without an explanation.
   Fix: a short line under the price — this may vary slightly from shop price; it's the most
   accurate reference because it's pulled directly from the live spot rate — plus a visible link to
   the source (gold-api.com), and a tuned per-karat calibration constant so the number lands close
   to the real board rate. **Always keep pursuing an actual retail-rate source** (e.g. a published
   Dubai board-rate feed) if one turns up — calibration constants are a stopgap, not the goal.
5. **"Last updated" timestamp must always be visible**, not a small footnote — sits directly under
   or beside the price at all times.
6. **CTA hierarchy was confusing with two co-equal buttons** (channel banner + bot banner side by
   side, plus a sticky bar repeating both). Lesson: **one dominant primary CTA** (follow the
   Channel, sticky on mobile) and the bot demoted to a small persistent secondary affordance (e.g.
   a floating action button), never two equally-weighted CTAs competing for the same tap.
7. **Digits: Western/Latin numerals only, everywhere — even inside Arabic text.** Never render
   Arabic-Indic digits (٠١٢٣...). In code: use `Intl.NumberFormat("en-US", …)` for prices/percents,
   and the `-u-nu-latn` locale suffix (e.g. `"ar-AE-u-nu-latn"`) for any `Intl.DateTimeFormat` used
   in Arabic copy, so dates/times stay in Latin digits too.

**Process / tooling gotchas worth remembering next time:**

- `next/font/google` throws a hard build error if a variable font config combines `axes` with a
  fixed `weight` array (hit this with Fraunces) — pick one or the other, not both.
- The `ui-ux-pro-max` design-system generator returned an off-target recommendation (3D product
  configurator pattern, generic blue palette) for a "gold price finance" query — useful for style
  inspiration but its top match needs human filtering for niche/informational products, don't
  apply it blindly.
- The `Claude_Preview` MCP tool failed to start the dev server in this environment
  (`EPERM: uv_cwd`, likely the space in the project folder path). Fallback that worked: run
  `next dev` directly via Bash in the background, verify with `curl` (status code + grep for
  price/digit patterns), and use the `playwright-skill` CLI runner for screenshots when a visual
  check is needed.

## Amendments — 2026-07-05 (session 2: strategy + layout v2 + design direction)

Decisions from the second brainstorm session. Where these conflict with anything below, these win.

1. **Money model confirmed: Channel followers are the #1 asset the site builds.** "Sell the
   site's daily traffic" was considered and rejected for v1 — a new domain with one Arabic page
   won't rank for months, Google answers the price query in the snippet, and ad money on a
   one-pager is pennies vs. one Channel-post sponsor at ~5k followers. Site = funnel door.
2. **Bot goes into maintenance mode — kept, frozen, demoted.** No new bot build effort. Its
   three standing roles: (a) the only *owned* audience (real phone numbers — Channel followers
   are anonymous and unexportable), (b) the future shop-leads revenue product ("shops near me"),
   (c) events data as sponsor-proof. Never promoted as a co-equal CTA.
3. **One Channel, not two.** A separate women's channel was considered and rejected: splits a
   zero-follower audience, doubles the daily manual post forever, and the nudge concept is
   untested. The women's angle lives in *content* instead: the nudge share-card variant +
   nudge-format channel post 1–2×/week. Measure reactions/follower spikes; spin off a women's
   channel only after the main one proves retention (~3–5k) and the format clearly outperforms.
4. **Layout v2 (7 blocks + sticky bar):**
   1. Hero — price, karat switcher, currency/unit picker, delta, timestamp, trust line.
      **No CTA button in the hero** — its job is trust. The sticky bar is on screen anyway.
   2. "هل اليوم مناسب للشراء؟" decision panel — 30-day-average badge, plain-language trend,
      cheapest-day stat → followed immediately by the one inline Channel CTA.
   3. 30-day SVG chart + small outbound link under it to
      https://goldprice.org/spot-gold.html labeled as *global spot analysis in USD/oz* (wording
      must pre-empt the "different number" confusion), opens new tab.
   4. **Why-gold strip — exactly 3 short lines, essence only** (held value across millennia;
      depends on no bank or company; she wears it and it's still savings — win-win). No direct
      religious framing. The full persuasion copy lives on the *share card*, not the page.
   5. Share button → sends the card image (Web Share, fallback download).
   6. Mini FAQ (shop-price difference, which karat, making charges, gold as savings) + JSON-LD.
   7. Footer (source note, privacy) — plus sticky Channel bar (mobile) and bot FAB throughout.
5. **Up-day degradation rule:** when today's price is at/above the 30-day average, the badge and
   the share card drop the "good day" line and show plain price + trend only. Never "buy before
   it rises" — no predictions, ever, anywhere.
6. **Chart backfill:** one-time import of ~30 days of daily prices at build time so the chart is
   full on day one (snapshots only exist since ~2026-07-04).
7. **Currencies confirmed:** all 6 (AED, USD, INR, PKR, EGP, PHP) stay despite the Arabic-only
   page — prices are Latin-digit numbers, readable regardless of language.
8. **Share card design is parked for its own session.** It is also the daily social-media card.
   Two distinct jobs already identified — broadcast card (branding/QR/follow) vs. nudge card
   (persuasion/why-now/why-gold) — do not force one card to do both.
9. **Design direction locked from `public/Design Inspiration/`** (logo + 3 references):
   - Warm near-black charcoal base (the logo's world), soft radial gold glow behind the hero
     number (the logo's halo).
   - One accent: champagne→amber gold gradient (logo ring) for the primary CTA, active karat,
     and key numbers. WhatsApp green reserved for the bot FAB only.
   - **Oversized numerals are the hero** (Planet Clock reference) — the price is typography,
     not a component.
   - Stats and indicators as floating rounded pills on the dark base (the "78%" reference).
   - Overall tone from the prayer-app reference: calm, generous spacing, single accent,
     understated trust microcopy under the CTA.
   - Noto Kufi Arabic for text; one clean geometric sans for the big Latin numerals; max 2 fonts.

## Goal & thesis

Build **returning users** that can be monetized long-term. Two complementary assets, in priority order:

1. **WhatsApp Channel followers** — the *reach* asset. Free unlimited daily broadcast, no tier limits, no per-message cost. The daily 9am price post is the future ad inventory (one sponsor at ~5k followers).
2. **Bot users** — the *identity + data* asset. Real phone numbers, per-user conversation history, events table already tracks what each user asks for. This is the CRM and the attribution layer for the eventual shop-leads model. Bot is the secondary CTA everywhere, never dropped.

The website is the **funnel door**, not the product: a landing surface for share cards, group posts, and QR codes, with one dominant CTA (follow the Channel) and a secondary one (chat with the bot). It also quietly starts the domain's SEO clock.

**Explicitly rejected for v1:** karat sub-pages, zakat calculator (revisit Jan 2027 pre-Ramadan as a campaign page), fair-price checker, English pages, city pages, web push, PWA, WhatsApp paid alerts.

## The 3 pieces (build order)

### Piece 1 — Channel + daily post pack

- Founder creates the WhatsApp Channel manually (one-time, human task).
- Extend the existing daily cron: after the midnight snapshot, generate a **post pack** at 08:45 UAE — dark price-card image (Piece 2) + Arabic caption (prices, 24h delta, good-day line, channel/bot links).
- **Constraint (verify at build time):** Meta has no public API for posting to Channels as of last check. Workaround: post pack is exposed at `/admin/post-pack` — image preview, caption with copy button, download button. Founder posts from the phone in ~30 seconds. If a Channels publishing API now exists, automate instead.
- Trigger variant: if 24h move exceeds ±1.5%, the pack gets an "الذهب يتحرك" headline version.

### Piece 2 — Share-card generator (one generator, three surfaces)

- `@vercel/og` endpoint, e.g. `/api/og/price-card`: dark charcoal card, gold accents, Noto Kufi Arabic, today's 24/22/21/18k AED prices, 24h delta arrow, date, logo.
- Variants via query params:
  - `og` — 1200×630 for the site's link preview (no QR; the link itself is the tap target).
  - `share` — square-ish, includes QR + wa.me link, for WhatsApp Status / download.
- Surfaces: (a) site OG image so shared links unfurl as a live price card, (b) daily channel post image, (c) bot "share" reply (Phase-0 item 1 — bot sends this image).

### Piece 3 — One-page site (gold24price.com homepage, replaces current minimal page)

**Status: reset, rebuilding from scratch — see amendments above for the corrected requirements.**
Arabic RTL, single route `/`, Western/Latin digits throughout:

1. **Hero:** interactive karat switcher (24/22/21/18k) with a fast, deliberate transition — not a
   static number. Below it: currency picker (AED + USD/INR/PKR/EGP/PHP) and gram/ounce toggle.
   Green/red 24h delta always shown. "آخر تحديث" timestamp always visible near the price.
2. **Retail-accuracy trust line** directly under the price: short note that the number may vary
   slightly from a shop's board rate, why it's still the most accurate reference (live spot-derived),
   and a link to the source.
3. **Good-day badge:** today vs 30-day snapshot average → e.g. "below the 30-day average by 2.1%"
   (savings framing, no trading advice).
4. **30-day line chart:** lightweight inline SVG, no charting library, fed by
   `getDailyAverages()`.
5. **Cheapest-day-this-week stat:** from snapshots ("Tuesday was the cheapest day this week").
6. **One dominant primary CTA** (sticky bottom bar on mobile): follow the Channel → channel invite
   link. Bot demoted to a small persistent secondary affordance (e.g. floating action button), not
   a co-equal banner.
7. **Share button:** Web Share API sharing the site URL (unfurls as the OG price card); fallback = download the `share` variant image.
8. **Small FAQ** (3–4 Q&A: why prices differ from shops, how often updated, what is 21k) with FAQPage JSON-LD.
9. Footer: privacy link, source note ("prices derived from the live global spot rate").

## Price data — derived retail rate

- `retail(karat) = spot_usd_per_ozt / 31.1035 × usd_aed × purity(karat) + calibration(karat)`
- `purity`: 24k=0.999, 22k=0.916, 21k=0.875, 18k=0.750.
- `calibration` — per-karat AED constants in config (env or DB config row), tuned once against the published Dubai board rate, adjustable without a deploy. Footnoted on the page.
- Bot and site use the same derivation lib so the numbers never disagree.

## Architecture & data flow

- Same Next.js app / Vercel / Neon. No new services; free tiers hold.
- `src/lib/rates.ts` (to be rebuilt — deleted in the 2026-07-05 reset): derivation + badge + cheapest-day logic, plus the new currency/unit conversion helpers. Consumed by page, OG endpoint, cron caption, and (later) bot. Nothing else imports it, so it's safe to redesign freely.
- Homepage: server-rendered, ISR revalidate ~300s (matches the existing 5-min lazy refresh).
- OG endpoint: cached with the same revalidation window.
- Snapshots: existing daily cron table powers the 30-day average and weekly stat.

## Design

Premium dark: near-black charcoal, gold-gradient accents, **Noto Kufi Arabic**, oversized numerals
(Western/Latin digits only), WhatsApp-green for the bot affordance, gold for the one primary CTA.
Mobile-first (mid-range Android is the target device), RTL-native, one lightweight inline SVG line
chart (no charting library dependency), Lighthouse mobile ≥ 90. Exact visual direction to be
re-decided from scratch for this rebuild.

## SEO plumbing (minimum, not the strategy)

Arabic title/description targeting "سعر الذهب اليوم في الإمارات", FAQPage JSON-LD, sitemap.xml, robots.txt, Search Console verification. Expansion (karat pages, articles) only after Search Console shows the page indexing and getting impressions.

## Error handling

- Price feed stale/failed → serve the last snapshot with its timestamp visibly shown; never a blank or fake-fresh price.
- Snapshot gaps (<30 days of data) → badge falls back to "vs 7-day average" or hides; never divides by zero.
- OG generation failure → static pre-rendered fallback card so link previews never break.

## Testing

- Unit: rate derivation per karat, badge thresholds, cheapest-day pick, stale-data fallback.
- Manual: RTL + Noto Kufi rendering on a real phone; share flow → WhatsApp unfurl shows the card; channel + bot links work.
- **Digit check:** grep rendered HTML for Arabic-Indic digits (٠-٩) — must be zero matches anywhere on the page.
- **Calibration check:** compare derived 24k price against a live phone-check with a real Dubai gold shop; tune per-karat calibration constants to close the gap.
- Lighthouse mobile ≥ 90 before ship.

## Success measures (30 days after ship)

- Channel followers (the number that matters).
- `site_cta_channel` / `site_cta_bot` click events (add to events table).
- Share button uses.
- Search Console: indexed + first impressions (patience metric, not a target).
