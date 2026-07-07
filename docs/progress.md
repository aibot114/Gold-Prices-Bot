# Gold Prices Bot — Progress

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
