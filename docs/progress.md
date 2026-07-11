# Gold Prices Bot — Progress

## Dubai Retail Price Source (in progress)
Spec: `docs/specs/dubai-retail-source-v1.md` (rev 4). Website-only second price
source from dubaicityofgold.com, user-selectable via dropdown. Lazy refresh (no
cron — Hobby plan blocks hourly). 7-item build order, stop-and-ask after each.

- **[1/7 ✅ 2026-07-10] Fixture + parser tests (test-first).** Captured real AJAX
  response to `src/lib/__fixtures__/dubai-retail-response.ts`. Extracted pure
  `parseDubaiRetailHtml(html, now?)` from `scrapeDubaiRetail`. Wrote
  `src/lib/dubai-retail.test.ts` (7 cases: 5 karats, thousands sep, garbage,
  minutes/hours/singular/missing timestamp). 6/7 FAIL as predicted — confirms
  BUG 1 (regex `.*?` can't cross the newline between karat and price spans).
- **[2/7 ✅ 2026-07-10] Fixed parser (BUG 1).** Added `s` (dotAll) flag to the
  price regex so lazy `.*?` crosses the newline to each karat's own AED value.
  All 7 tests green against the real fixture. Next: [3/7] fix duplicate-snapshot
  race (BUG 2) in `getDubaiRetailDisplayPrices`.
- **[3/7 ✅ 2026-07-10] Fixed duplicate-snapshot race (BUG 2).**
  `getDubaiRetailDisplayPrices` no longer calls `getPriceContext()` internally —
  it now accepts `fxRates` as a parameter (pure conversion). `getDisplayPrices`
  accepts an optional `PriceContext` to skip its own fetch. Both pages call
  `getPriceContext()` once, then pass `ctx` and `ctx.current.fxRates` to the two
  helpers in `Promise.all`. No-args callers (bot, OG, daily-pack) unchanged.
  All 20 tests green. Next: [4/7] SiteContent normalized view + dropdown + BUG 3
  default.
- **[4/7 ✅ 2026-07-10] SiteContent normalized view + dropdown + BUG 3 default.**
  Added `NormalizedView` interface — both sources reduce to one shape
  `{rows, karats, timestamp, isStale, attribution, change}` via `useMemo`. Replaced
  `activeCarat: Carat` with `activeKarat: string`; when switching retail→spot on 14K
  it clamps to 24K. Sparkline uses derived `sparkCarat: Carat`. Source dropdown
  (pill toggle: "العالمي/دبي" · "Spot/Dubai") renders only when `retailPayload`
  exists. BUG 3 fixed: default = `dubai-retail` when available; localStorage
  reconciled after mount (no hydration mismatch). Footer attribution is dynamic.
  Browser-verified: 14K shows/hides, clamp works, change badge spot-only, footer
  switches, localStorage persists, AR + EN both fine. All 20 tests green.
  Next: [5/7] add strings (both pages) + attribution wiring.
- **[5/7 ✅ 2026-07-10] Strings + attribution wiring.** Added `sourceLabel`,
  `sourceSpot`, `sourceRetail`, `sourceRetailAttribution` to `SiteStrings`
  interface and both page files (AR + EN). Replaced all inline `lang === "ar"`
  checks in SiteContent dropdown and view useMemo with string props. Footer
  attribution now driven entirely through strings. All 20 tests green, browser
  verified. Next: [6/7] full browser verification pass.
- **[6/7 ✅ 2026-07-11] Full browser verification pass.** Spot-only mode
  browser-verified on AR + EN: karat switching (4 karats, correct prices), currency
  sheet (6 currencies + gram/ounce), change badge, context cards (pinned to AED),
  footer attribution, language toggle, CTA links, FAQ. Source selector correctly
  hidden when `retailPayload` is null. Code-verified retail paths: default
  dubai-retail when available, localStorage reconciliation, 14K→24K clamp, change
  null for retail, dynamic footer attribution, all 4 source strings in both pages.
  No console errors, no hydration mismatches. TypeScript clean, 20/20 tests pass.
  Retail selector couldn't be browser-tested (scrape fails locally — ECONNRESET)
  but code paths verified by review + unit tests.
  Next: [7/7] deploy and production smoke test.

## Last completed (2026-07-05)
- **Website v1 deployed to production**: https://www.gold24price.com
- Arabic homepage at `/` (RTL), English at `/en` (LTR), OG image at `/api/og/price-card`.
- Daily-pack cron at 04:00 UTC (08:00 UAE) sends price image to owner's WhatsApp.
- Settings table + calibration editor in admin — adjusts prices live, no redeploy.
- `getDisplayPrices()` shared helper used by site + bot.
- `sendImage()` added for Cloud API image-by-link.
- Env vars set: `OWNER_WA_PHONE=971507317510`, `NEXT_PUBLIC_BOT_URL`, `NEXT_PUBLIC_CHANNEL_URL` (placeholder).
- Used `next/og` (not `@vercel/og`) for ImageResponse — works on Next.js 16.

## What works now (E2E verified)
- Homepage renders live prices, Arabic RTL, karat/currency/unit switching.
- English page at /en with LTR layout.
- OG image endpoint returns 200 PNG (34KB) with live price.
- Admin dashboard with calibration editor.
- Bot still live on UAE number, all 13 tests passing.
- Daily snapshot cron (midnight UTC) + daily-pack cron (04:00 UTC).

## Next up

### Content Automation Engine v1 (2026-07-10) — approved, next build
Brainstormed and approved: `docs/specs/content-automation-v1.md` ("Ritual then Firehose")
+ `docs/specs/channel-playbook-v1.md` (per-channel content types, 2026 algorithm notes,
cadence, funnel map). Shop-rate comparison idea was pressure-tested and rejected (rates are
uniform; making charges aren't scrapeable) — replaced by weekly offers roundup.

**Session-2 amendments (playbook wins over automation spec where they conflict):**
- **TikTok OUT for now** — Instagram Reels is the discovery firehose (re-entry trigger in playbook).
- Ahmed has now CREATED: WhatsApp Channel ✅, Instagram page ✅, Facebook page ✅.
  → Get the Channel invite URL + set `NEXT_PUBLIC_CHANNEL_URL` in Vercel prod + rebuild
  (dead-CTA blocker can finally be closed).
- Locked: strictly faceless content · 15–30 min/day founder time · Arabic-first with EN
  subtitles/line baked into visuals.
- Build order still: week 1 board-rate scraper + CTA fix + daily post-pack DM → week 2 poll +
  milestone detector + Gate 0 → weeks 3–4 video pipeline to IG Reels + FB (Graph API).

### Website critique (2026-07-05) — pre-MVP-launch fix list

Full site review done. Blockers must land before calling this MVP-ready; 🟡 should
land same pass since they're cheap; 🟢 defer. Verified live against dev server
(port 3021) unless noted.

**🔴 Blockers**
- [ ] **CTA is a dead link** — homepage renders `href="#"` for both the WhatsApp
      Channel CTA and bot row because `NEXT_PUBLIC_CHANNEL_URL`/`NEXT_PUBLIC_BOT_URL`
      are baked in at build time. progress.md already flags `NEXT_PUBLIC_CHANNEL_URL`
      as a placeholder — confirm the real Channel URL is set in Vercel prod env
      **and a fresh prod build is triggered** (env-var-only changes don't take
      effect without a rebuild). [src/app/(site)/SiteContent.tsx:122](../src/app/(site)/SiteContent.tsx#L122)
- [ ] **Privacy page unreadable** — light-on-dark text classes (`text-zinc-200/300`)
      left over from the old dark homepage, now sitting on a white background.
      Restyle to the paper palette. [src/app/privacy/page.tsx:9](../src/app/privacy/page.tsx#L9)
- [ ] **Wrong currency in context cards/trend chart** — cheapest-day price,
      sparkline, and trend-chart min/max are computed server-side in AED only, but
      render under whatever currency the user picks client-side. Switching to USD
      shows a hero price of ~134 next to a "cheapest day" still reading ~490.
      Cheapest fix: pin those three sections to AED and label them explicitly.
      [src/app/(site)/SiteContent.tsx:276](../src/app/(site)/SiteContent.tsx#L276),
      [:424](../src/app/(site)/SiteContent.tsx#L424)

**🟡 Important, cheap**
- [ ] **Wrong Arabic font family** — spec (and progress.md "Key facts") calls for
      Noto Naskh Arabic headings + Noto Sans Arabic body, but
      [src/app/layout.tsx:8](../src/app/layout.tsx#L8) loads Noto **Kufi** Arabic for
      everything. This is most of why the page "feels wrong" — Kufi fights the
      paper/editorial look. Also missing the Playfair `gold24price` wordmark in the
      header (spec has it; only the 32px logo image renders today).
- [x] **"Since yesterday" badge has no upper bound** — added 36h floor to
      `getPriceContext` query so stale comparisons (>36h old) return `null` and
      the badge hides automatically. [src/lib/prices.ts:117](../src/lib/prices.ts#L117)
- [x] **Calibration premium applied consistently** — sparkline, 30-day avg, and
      cheapest-day now use `calibratedGramPrice` (matching the hero price) on both
      AR and EN pages. Removed unused `gramPrice`/`aedRate` imports.
- [x] **`public/Design Inspiration/` moved** — relocated to `docs/design-inspiration/`, no longer web-accessible.
- [x] **`robots.ts` / `sitemap.ts` added** — disallows `/admin/`, sitemap covers `/`, `/en`, `/privacy` with `hreflang` alternates for Arabic/English.
- [ ] **Arabic OG/share image renders in English** — both branches of the lang
      ternary are identical text; WhatsApp shares to Arabic audience preview in
      English. Needs an Arabic font loaded into `ImageResponse`; fine to defer if
      time-boxed. [src/app/api/og/price-card/route.tsx:25](../src/app/api/og/price-card/route.tsx#L25)

**🟢 Nice-to-have, post-MVP**
- [ ] `/en` still renders inside root `<html lang="ar" dir="rtl">` (LTR div wrapper
      doesn't fix scrollbar side or SEO lang signal) — needs per-locale root layouts.
- [ ] 30-day card shows a bare signed percentage; spec wants savings framing
      ("أقل بـ 1.1%").
- [ ] `getDailyHistory` pulls every snapshot row for 30 days and dedupes in JS —
      fine at current scale, a SQL `DISTINCT ON` would be cleaner later.
- [ ] FAQ buttons missing `aria-expanded`, karat coins missing `aria-pressed`.
- [ ] Leftover template SVGs in `public/` (`next.svg`, `vercel.svg`, etc.); privacy
      policy text only covers the bot, not the website; no `x-default` hreflang.

## Design 360 review (in progress — 2026-07-11)
Full design + OG review. Direction agreed with owner: site's #1 job = glanceable
price utility for **jewelry buyers**; **Dubai retail** is the brand's default price
(site AND OG); desktop = two-column dashboard; mobile = moderate declutter.
Also applying the WEBSITES Obsidian wiki's Arabic/RTL rules (Latin numerals,
line-height 1.85, letter-spacing 0). Sequenced ①→②→③, stop-and-verify each.

- **[① ✅ 2026-07-11] OG card synced + RTL fixed.** Rebuilt
  `src/app/api/og/price-card/route.tsx`. Now defaults to Dubai retail (matches the
  page; spot fallback if scrape stale) via `getPriceContext` → `getDisplayPrices` +
  `getDubaiRetailDisplayPrices`, calibrated sparkline. Karat pill = charcoal `#1C1917`
  + gold `#E6C34A` (site's active-state identity). Latin numerals (`عيار 24`, was
  `عيار ٢٤` — violated wiki Arabic rule #1). `direction: rtl` on all Arabic text nodes.
  Source attribution line added (`أسعار دبي · سنشري جولد`). Buyer-framed semantic delta
  (down=green, up=red, ▲▼) — only shows in spot-fallback (retail has no day history yet,
  matches site). Verified: rendered AR+EN locally, both read correctly, price 496.50 AED
  matches the site's default exactly. Open Q for owner: whether to show a global-market
  delta on the card even in retail mode. Next: ② mobile hero declutter.

- **[② ✅ 2026-07-11] Mobile hero decluttered.** `SiteContent.tsx` + both pages.
  Removed the two stat cards (avg30 + cheapest) → **removed the whole `computeStats`/
  `stats` pipeline** from both pages and the `stats` prop. `src/lib/site-stats.ts` is now
  ORPHANED (no remaining importers) — left on disk, flagged for deletion, not removed
  unprompted. Chart is now self-contained + 30-day-consistent: timeframe label
  ("آخر 30 يوم" / "Last 30 days") + min–max range ticks, and the **lowest bar is
  highlighted green with a dot + "أدنى سعر"/"Lowest" in its tap tooltip** (folds the old
  cheapest-day card into the chart). **Unified color to buyer framing everywhere**
  (up=red, down=green) — the delta badge previously used up=green, now matches the OG.
  Source toggle gained a one-line plain-language hint (spot vs retail). **Retail now
  shows a "since yesterday" delta** by reusing the spot day-change % (retail has no
  stored history; the daily % move is a single market fact — approximation noted).
  h1 bumped to 17px bold ink (was 15px semibold grey — weakest text on the page).
  Verified: typecheck clean, 20/20 tests green, AR+EN rendered in browser. Next:
  ③ desktop two-column layout.

- **[③ ✅ 2026-07-11] Desktop two-column dashboard.** `SiteContent.tsx` +
  `globals.css`. Main container widens `lg:max-w-5xl`. Hero card becomes a CSS
  Grid at `lg:` only (`.hero-grid` + `.area-*` classes in globals.css, named
  `grid-template-areas`) — **DOM/tab order is untouched**, only the `lg:`
  media query rearranges it visually into price-column-left / chart-column-right,
  so screen-reader and keyboard order stay identical to mobile. Below 1024px
  it's a plain stacked flow exactly as before (no grid applied) — verified by
  screenshotting mobile AR after the change, pixel-identical to the ② output.
  FAQ becomes `lg:grid-cols-2`. **Currency picker**: extracted the shared
  currency/unit buttons into one `currencyOptions` JSX fragment (no duplicated
  markup) rendered inside two shells — the existing mobile bottom sheet
  (`lg:hidden`) and a new desktop popover anchored under the chip
  (`hidden lg:block`, positioned with the logical `end-0` property so it
  mirrors correctly in RTL — ties into the wiki's CSS-logical-properties rule).
  An invisible `lg:block` click-catcher closes the popover on an outside click.
  Verified with Playwright: desktop AR+EN screenshots (chart/labels mirror
  correctly RTL→LTR), popover open/select-closes/outside-click-closes all
  confirmed programmatically, typecheck clean, 20/20 tests green.
  All three ①②③ steps done. Next: apply remaining wiki Arabic/RTL rules
  (Latin numerals audit, line-height/letter-spacing in globals.css), then
  write the pattern back to the WEBSITES Obsidian wiki.

- **[Wiki RTL rules audit ✅ 2026-07-11] Latin numerals / line-height / letter-spacing.**
  Latin numerals: already compliant everywhere (`Intl.NumberFormat("en-US", …)` for
  prices, `-u-nu-latn` locale for Arabic dates; no hardcoded Arabic-Indic digits in
  `src/`). Letter-spacing: already compliant — the only two `tracking-tight` uses are
  on the `gold24price` Latin wordmark and hero price digits, never on Arabic script.
  Line-height: only real gap. Added `.ar-body-text` rule in `globals.css` scoped to
  `[dir="rtl"]` (line-height 1.85, letter-spacing 0), applied to the two genuine
  sentence-length body-copy elements — FAQ answers and footer attribution/disclaimer
  — leaving short single-line UI labels untouched (English unaffected, no JSX
  duplication needed since it keys off the existing `dir` attribute). Verified via
  Playwright screenshot: FAQ answer wraps with comfortable spacing, no overlap.
  Typecheck clean, 20/20 tests green. Obsidian wiki write-back still pending
  (couldn't locate/read the vault this session — parent directory listing was
  blocked by macOS file permissions; owner may need to grant Full Disk Access or
  point to the vault path directly).

### Other pending items
- **Create WhatsApp Channel** from Gold24Price business identity, update `NEXT_PUBLIC_CHANNEL_URL` env var.
- **Manual testing**: Lighthouse mobile, real WhatsApp share preview, daily-pack DM end-to-end.
- **Bot calibration integration**: update bot's `buildPriceCard()` to use `getDisplayPrices()` so calibration applies to bot too.
- **Add v1 tests**: calibration math, daily bucketing, 30-day stats, OG endpoint smoke.
- **Promotion strategy**: `docs/specs/promotion-strategy-v1.md` once Channel is live.
- Phase 2 backlog: QR codes, daily price alerts (needs template approval + business verification).

## Key facts
- Stack: Next.js 16 App Router + Neon (Drizzle) on Vercel; ISR 5-min + daily cron snapshot.
- Fonts: Noto Naskh Arabic (headings), Noto Sans Arabic (body), Playfair Display (digits/wordmark).
- Design: paper `#F5F0E4`, charcoal `#231F14`, gold `#C9A227`/`#E6C34A`, CTA green `#25D366`.
- Production WABA: gold24price (`1519664465865218`), Phone ID `1273030072563152`.
- Owner phone for daily-pack: `971507317510`.
- v1 website spec: `docs/specs/website-v1-spec.md`
