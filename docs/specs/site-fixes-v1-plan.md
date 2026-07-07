# Site Fixes v1 — Plan (2026-07-07)

Investigation of user-reported issues on gold24price.com. **Plan only — nothing fixed yet.**

---

## Issue 1 — WhatsApp channel CTA links to the wrong URL

**Root cause (confirmed):** The production env var on Vercel is wrong. Pulled values:

```
NEXT_PUBLIC_CHANNEL_URL="https://www.gold24price.com\n"   ← points to the site itself + literal \n
NEXT_PUBLIC_BOT_URL="https://wa.me/971524013502\n"        ← correct URL but trailing literal \n
```

Local `.env.local` has the correct channel URL: `https://whatsapp.com/channel/0029VbDnHv52P59puFxIBg0k`. The CTA in `SiteContent.tsx:124` reads `NEXT_PUBLIC_CHANNEL_URL`, which is inlined **at build time**, so the deployed site links to itself.

**Fix:**
1. Remove and re-add both vars with clean values (no trailing newline — use `printf`, not `echo`):
   ```bash
   vercel env rm NEXT_PUBLIC_CHANNEL_URL production -y
   printf 'https://whatsapp.com/channel/0029VbDnHv52P59puFxIBg0k' | vercel env add NEXT_PUBLIC_CHANNEL_URL production
   vercel env rm NEXT_PUBLIC_BOT_URL production -y
   printf 'https://wa.me/971524013502' | vercel env add NEXT_PUBLIC_BOT_URL production
   ```
2. **Redeploy** (`vercel --prod`) — required because `NEXT_PUBLIC_*` values are baked into the client bundle at build time.
3. Verify: `curl -s https://www.gold24price.com | grep -o 'whatsapp.com/channel[^"]*'`.

---

## Issue 2 — Chart looks wrong (flat line, then a huge spike)

**Root cause (confirmed in DB):** `scripts/backfill-history.ts` inserted 30 days of **simulated** prices centered on ~$3,230/oz (sin/cos waves + random noise), but the real spot price is ~$4,130–4,200/oz. DB query confirms:

| Dubai date range | Data | Spot USD/oz |
|---|---|---|
| Jun 4 – Jul 3 | fake (1 noon snapshot/day) | ~3,187–3,306 |
| Jul 4 – today | real (live snapshots) | ~4,127–4,202 |

So the chart shows a flat fake month, then jumps ~28% where real data begins. This same fake data also poisons the "vs 30-day average" stat (+28% currently) and "cheapest day" card.

**Fix:**
1. Delete the fake rows (everything before real collection started on Jul 4 Dubai):
   ```sql
   DELETE FROM price_snapshots WHERE fetched_at < '2026-07-03 20:00:00+00';
   ```
2. Backfill **real** history: rewrite `scripts/backfill-history.ts` to fetch real daily XAU/USD closes from Stooq's free CSV endpoint (no API key): `https://stooq.com/q/d/l/?s=xauusd&i=d`. Parse the last ~30 daily closes, insert one snapshot per day at 08:00 UTC (noon Dubai). Use current FX rates for all days — AED is pegged (3.6725) so AED history stays accurate; other currencies are approximate, which is acceptable.
3. Run the script once, then verify with a DB peek that daily spot values are continuous (~4,000–4,200 range, no cliff).
4. Delete or clearly mark the old simulation logic so it can't be run again.

---

## Issue 3 — "When you fetch the price, are you updating the trendline?"

**Answer: yes — no bug here.** The pipeline works like this:
- Every page render (ISR revalidate = 300s) calls `getPriceContext()`, which inserts a fresh snapshot if the latest is older than 5 minutes ([prices.ts:88](src/lib/prices.ts)).
- A daily cron (`/api/cron/snapshot`, midnight UTC) guarantees at least one snapshot per day even with zero traffic.
- `getDailyHistory()` buckets snapshots by Dubai calendar day, keeping the **most recent snapshot per day** — so today's chart point tracks the live price, and each past day holds its last recorded price.

The chart only *looked* broken because of the fake backfill data (Issue 2). No code change needed.

---

## Issue 4 — Remove the second (big) chart, keep the sparkline next to the price

**Fix (all in `src/app/(site)/SiteContent.tsx`):**
1. Delete the "Trend card" block (lines 288–296, the `{sparkline.length >= 5 && ...}` section).
2. Delete the `TrendChart` component (lines 408–451).
3. Remove `trendLabel` and `lastNDays` from the `SiteStrings` interface (lines 31–32) and from the `strings` objects in both `page.tsx` (lines 99–100) and `en/page.tsx` (lines 92–93).
4. The hero sparkline (lines 214–217) stays and already reflects the same 30-day history; once Issue 2's data cleanup lands it will render correctly.

---

## Issue 5 — Use Noto Kufi Arabic everywhere

**Current state:** No Noto Kufi anywhere. Root layout ([layout.tsx:9-28](src/app/layout.tsx)) loads Noto Naskh Arabic (`--font-naskh`), Noto Sans Arabic (`--font-sans-ar`, body default), and Playfair Display (`--font-playfair`, used for the big price, karat coins, logo). Additionally, the **OG price card loads no fonts at all** — `route.tsx:65-66` hardcodes `naskhFont`/`playfairFont` to `null`, so the `loadFont()` helper is dead code and OG images render in system default fonts.

**Fix:**
1. `src/app/layout.tsx`: replace `Noto_Naskh_Arabic` + `Noto_Sans_Arabic` with a single `Noto_Kufi_Arabic` import (weights `["400", "500", "700"]`), variable `--font-kufi`. Set `<body>` font-family to it. Keep or drop Playfair per taste — user said Kufi *everywhere*, so drop Playfair and let numerals render in Kufi too.
2. `src/app/(site)/SiteContent.tsx`: replace every `font-[family-name:var(--font-naskh)]` and `font-[family-name:var(--font-playfair)]` with the Kufi var (or remove the class entirely to inherit from body). Same for the `fontFamily="var(--font-playfair)"` in the SVG axis labels (if the trend chart weren't being deleted — it is, so just the sparkline card/headers).
3. `src/app/api/og/price-card/route.tsx`: actually load the font — replace the null consts with `const kufiFont = await loadFont("Noto Kufi Arabic", 700)`, push it into `fonts` as name `"NotoKufi"`, and set `fontFamily: "NotoKufi"` in the JSX styles (replacing NotoNaskh/PlayfairDisplay references). Remove the now-unused Playfair loading path.
4. Verify: build locally, screenshot `/` and `/api/og/price-card` — Arabic text renders in Kufi (angular, geometric letterforms vs Naskh's cursive).

---

## Issue 6 — "Cheapest day this week: Wednesday" shown on a Tuesday

Three stacked problems in `page.tsx:60-73` (duplicated in `en/page.tsx:53-66`):

1. **Fake data** — the cheapest price is being picked from simulated backfill days (Issue 2). Fixing the data fixes the nonsense values.
2. **Label/window mismatch** — the code scans the **trailing 7 days** (`history.slice(-7)`), which legitimately includes *last* Wednesday, but the label says "this week". Fix: change the label to "أرخص يوم في آخر ٧ أيام" / "Cheapest in the last 7 days" (recommended — simpler and always meaningful), or restrict the window to the current week starting Monday.
3. **Timezone bug** — `new Date(b.date + "T00:00:00+04:00").toLocaleDateString(locale, { weekday: "long" })` omits `timeZone`. On Vercel (UTC servers) that instant is 20:00 the *previous* day, so the displayed weekday is shifted one day back. Fix: add `timeZone: "Asia/Dubai"` to the options.

Also: extract this stats logic (avg30 + cheapest day + sparkline mapping) into a shared helper (e.g. `src/lib/site-stats.ts`) — it's copy-pasted identically in both pages, so every fix currently has to be made twice.

---

## Additional issues found during review

1. **`/en` page has no metadata** — `en/page.tsx` exports no `metadata`, so the English page inherits the Arabic title/description from the root layout (bad for SEO and social shares). Add an English `metadata` export with `alternates.canonical: "/en"`.
2. **Footer source line is misleading** — it credits `open.er-api.com`, but that's only the FX source; spot gold comes from gold-api.com (fallback Swissquote). Update the copy in both pages' `strings.source`.
3. **Stat cards are AED-only** — "cheapest day" and "vs 30-day avg" always show AED even after the user switches currency in the sheet. Either convert them with the selected currency or accept as intentional (they're context, not quotes). Low priority.
4. **`formatPrice()` ignores its `currency` param** in `SiteContent.tsx:63` — cosmetic dead parameter, remove while touching the file.

---

## Issue 7 — Top-notch Arabic SEO

**Current state:** Basic SEO is in place (metadata, sitemap, robots.txt, hreflang, JSON-LD FAQ + WebSite schema, OG/Twitter cards). Good starting point, but missing several things that matter for Arabic search dominance.

**Gaps and fixes:**

### 7a. Structured data — add Product/Offer schema for gold prices

Google can show price rich snippets for commodities. Add JSON-LD `Product` schema with `offers` for each karat on both pages. This is the single highest-impact SEO move for a price site.

**Where:** Both `page.tsx` and `en/page.tsx` — in the existing `<script type="application/ld+json">` block.

```json
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "سعر الذهب عيار 24 في الإمارات",
  "description": "سعر جرام الذهب عيار 24 الحي في الإمارات",
  "brand": { "@type": "Brand", "name": "XAU" },
  "offers": {
    "@type": "Offer",
    "price": "<24k-gram-price>",
    "priceCurrency": "AED",
    "availability": "https://schema.org/InStock",
    "priceValidUntil": "<fetchedAt + 1 hour ISO>",
    "url": "https://www.gold24price.com"
  }
}
```

Add one `Product` per carat (24, 22, 21, 18). Same for English page with English `name`/`description`.

### 7b. BreadcrumbList schema

```json
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "الرئيسية", "item": "https://www.gold24price.com" }
  ]
}
```

### 7c. Arabic keyword-rich `<h1>`

Currently no `<h1>` on the page at all — the kicker "سعر الذهب اليوم" is a `<p>` tag. Change to `<h1>` with semantic secondary text:

**Arabic:** `<h1>سعر الذهب اليوم في الإمارات — لحظة بلحظة</h1>` (targeting "سعر الذهب اليوم في الإمارات")  
**English:** `<h1>Gold Price Today in UAE — Live Spot Rates</h1>`

**Where:** `SiteContent.tsx` — change the kicker `<p>` to `<h1>` (visually identical, add `className` to match current size).

### 7d. Meta keywords & extended description

Current Arabic meta description is good but short. Expand to ~155 chars hitting key long-tail queries:

> أسعار الذهب اليوم في الإمارات لحظة بلحظة — عيار 24، 22، 21، 18 قيراط بالدرهم الإماراتي والدولار. سعر جرام الذهب وأونصة الذهب. تحديث كل 5 دقائق من الأسعار العالمية.

Key Arabic queries to hit: `سعر الذهب اليوم`, `سعر الذهب في الإمارات`, `سعر جرام الذهب`, `اسعار الذهب اليوم بالدرهم`, `سعر الذهب عيار 24`.

**Where:** `src/app/(site)/page.tsx` metadata and root `layout.tsx` metadata.

### 7e. `<html lang>` per route

Root layout hardcodes `lang="ar"`. The `/en` route wraps children in `<div lang="en" dir="ltr">` but the `<html>` tag still says `ar`. This confuses Google for the English page.

**Fix:** This is tricky with a shared root layout. Best approach: move the `lang` and `dir` attributes to be dynamic. In `layout.tsx`, accept a prop or use `headers()` to detect the locale segment, or restructure to use route groups with separate layouts that each set `<html lang>` correctly. Simplest: create `src/app/(site)/layout.tsx` to set `lang="ar" dir="rtl"` and `src/app/(site)/en/layout.tsx` already sets `lang="en" dir="ltr"` — but they both nest inside root layout's `<html lang="ar">`. 

**Pragmatic fix:** Use `usePathname` or server-side detection in root layout to set the correct `lang`/`dir` on `<html>`.

### 7f. Semantic HTML improvements

- Wrap the carat selector in `<nav aria-label="...">` 
- Add `role="main"` or `<main>` wrapper around content
- Add `aria-current="page"` to active language toggle
- Add `<time datetime="...">` around the timestamp

**Where:** `SiteContent.tsx`

---

## Issue 8 — Show currency code next to the price

**What the user wants:** A small "AED" (or selected currency code) label displayed right next to the big price number.

**Current state (`SiteContent.tsx:190-199`):** Price is a giant `<span>` with the price number, and below it a `<p>` with "AED للـجرام · عيار 24". The currency code is buried in the subtitle, not visually adjacent to the number.

**Fix in `SiteContent.tsx`:**

In the price block (line 191–195), add a small currency suffix inline with the number:

```tsx
<div className="flex items-baseline gap-2">
  <span className="text-[58px] leading-none tracking-tight text-[#231F14]">
    {formatPrice(displayPrice, currency)}
  </span>
  <span className="text-base text-[#8A7F63] font-medium">
    {currency}
  </span>
</div>
```

Use `items-baseline` so "AED" aligns with the bottom of the number. `text-base` (~16px) gives a clear but unobtrusive label. Use the raw currency code (AED/USD/INR) — no Arabic translation, per user preference.

---

## Issue 9 — OG share image: show all carat prices

**Current state:** The OG image (`route.tsx`) **already shows all 4 carat prices** — 24K hero on the left column, 22K/21K/18K on the right column with prices. This is working as requested.

**Remaining OG issue:** The fonts aren't loading (hardcoded to `null`), so the OG image renders in system fonts — this is covered in Issue 5 (Kufi font fix).

No additional changes needed for the OG layout itself.

---

## Issue 10 — Share button: more prominent, next to the channel CTA

**Current state (`SiteContent.tsx:156-166`):** Share button is a small icon in the top-right header, far from the CTA. Easy to miss.

**Fix:** Move the share button next to the WhatsApp channel CTA (line 249–262) as a small square button:

```tsx
{/* CTA row */}
<div className="mt-4 flex gap-2">
  <a
    href={channelUrl}
    target="_blank"
    rel="noopener noreferrer"
    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#25D366] py-3.5 text-base font-medium text-[#06301B] transition-opacity hover:opacity-90 active:opacity-80"
    style={{ minHeight: 48 }}
  >
    <svg ...>...</svg>
    {strings.ctaText}
  </a>
  <button
    onClick={handleShare}
    className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#D9CDAD] bg-white/60 text-[#6B6353] hover:border-[#C9A227] transition-colors"
    aria-label={strings.shareLabel}
  >
    <svg width="20" height="20" ...>...</svg>
  </button>
</div>
```

This puts the share button as a 48×48 square right next to the green CTA. Remove the share icon from the header (line 156–166).

---

## Issue 11 — Currency switcher: use AED/USD codes, make pill thicker

**Current state (`SiteContent.tsx:177-185`):** The currency pill shows Arabic names ("درهم · جرام") and is a thin chip that looks like a label, not a button.

**Two fixes:**

### 11a. Use currency codes, not Arabic names

Change line 181 from:
```tsx
{CURRENCY_NAMES[currency]?.[lang] ?? currency} · {unitLabel}
```
to:
```tsx
{currency} · {unitLabel}
```

This shows "AED · جرام" instead of "درهم · جرام". The `CURRENCY_NAMES` record can stay for any other place it's used, or be cleaned up later.

Also in the subtitle below the price (line 197), change from `CURRENCY_NAMES[currency]?.[lang]` to just `currency`.

### 11b. Make the pill thicker and clearly tappable

Current classes: `px-3 py-1 text-xs` — too thin. Change to:

```tsx
className="flex items-center gap-1.5 rounded-full border-2 border-[#D9CDAD] bg-white/70 px-4 py-2 text-sm font-medium text-[#6B6353] hover:border-[#C9A227] active:bg-white/90 transition-colors shadow-sm"
```

Key changes:
- `border` → `border-2` (thicker border signals interactivity)
- `py-1` → `py-2` (taller hit target, ~40px total)
- `px-3` → `px-4` (wider)
- `text-xs` → `text-sm font-medium` (more readable)
- Added `shadow-sm` for depth cue that it's clickable
- Added `active:bg-white/90` for tap feedback

Similarly in the bottom sheet currency grid (line 369), the selected state is fine but the unselected pills should match the improved styling.

---

## Execution order (updated)

### Phase 1 — Env vars (no code)
1. Fix `NEXT_PUBLIC_CHANNEL_URL` and `NEXT_PUBLIC_BOT_URL` on Vercel production (Issue 1).

### Phase 2 — Data cleanup
2. Delete fake backfill rows from DB (Issue 2).
3. Rewrite `scripts/backfill-history.ts` with real historical data and run it (Issue 2).

### Phase 3 — Code changes
4. **Font swap** — Replace Noto Naskh + Noto Sans + Playfair with Noto Kufi Arabic in `layout.tsx` (Issue 5).
5. **SiteContent.tsx overhaul:**
   - Remove second chart + TrendChart component (Issue 4).
   - Add currency code next to price (Issue 8).
   - Move share button next to CTA as square (Issue 10).
   - Currency pill: use codes not Arabic, make thicker (Issue 11).
   - Change kicker `<p>` to `<h1>` (Issue 7c).
   - Semantic HTML: `<main>`, `<time>`, `<nav>` (Issue 7f).
   - Remove dead `currency` param from `formatPrice()` (extra 4).
   - Clean up `SiteStrings` interface: remove `trendLabel`, `lastNDays`.
6. **Stats logic** — Extract shared stats helper to `src/lib/site-stats.ts` (Issue 6).
7. **Both page.tsx files:**
   - Use shared stats helper (Issue 6).
   - Fix cheapest-day label + timezone bug (Issue 6).
   - Add Product/Offer + BreadcrumbList JSON-LD (Issue 7a, 7b).
   - Expand Arabic meta description (Issue 7d).
   - Fix footer source copy (extra 2).
8. **Root layout.tsx** — Dynamic `lang`/`dir` on `<html>` based on route (Issue 7e). Expanded meta description.
9. **OG card** — Wire up Noto Kufi font loading, replace font references (Issue 5).

### Phase 4 — Verify & deploy
10. `npx next build` locally — must pass.
11. `vercel --prod` — redeploy with fixed env vars + all code changes.
12. Verify: channel link, chart, cheapest-day, fonts, OG image, share button, currency pill, `<h1>`, structured data (Google Rich Results Test).
