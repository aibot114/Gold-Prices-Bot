# Dubai Retail Price Source v1

**Status:** In progress (2026-07-10, rev 4 — repair + completion spec)
**Scope:** Website only (bot unchanged)

## For the AI picking this up

Partial implementation already exists and **contains known bugs** (see "Current
state" below). Do **not** assume existing code is correct. Work the Build Order
top to bottom. **After completing each numbered Build Order item:** update
`docs/progress.md`, then STOP and ask the user whether to continue, naming the
next item and how many items remain. Do not batch multiple items without asking.

Hard rules learned from the first pass (do not repeat these mistakes):
- **Test the parser before trusting it.** Write the parser test with a real
  captured HTML fixture *before* wiring anything to UI.
- **Never widen the `Carat` type.** It is shared by the bot, OG card, sparkline,
  and `calibratedGramPrice()`. 14K must never flow into any spot calculation.
- **One render path.** Normalize both sources into a common shape so the JSX does
  not fork into spot-vs-retail branches everywhere.
- **One `getPriceContext()` call per render.** It has a write side effect
  (inserts a snapshot when stale). Two concurrent calls = duplicate rows +
  doubled upstream fetches.

## Problem

The site shows calculated prices (international spot + FX + manual calibration).
Dubai users want the **Dubai Jewellery Group suggested retail price** published by
dubaicityofgold.com. Add it as a second source users pick from a dropdown;
the existing spot source stays the fallback and is never removed.

## Data Source

**Dubai City of Gold** (dubaicityofgold.com), by Dubai Jewellery Group.

- **Endpoint:** `POST https://dubaicityofgold.com/wp-admin/admin-ajax.php`
- **Body:** `action=sortd_gold_price&date=YYYY-MM-DD` (today, Asia/Dubai)
- **Response:** `{ success: true, data: "<html fragment>" }`
- **HTML shape (NOTE: spans are on SEPARATE LINES):**
  ```html
  <div class="sortd-gold-price-item">
      <span class="sortd-gold-type">24K Gold</span>
      <span class="sortd-gold-value">AED 494.00</span>
  </div>
  ```
- **Freshness label:** `<span class="update-dte">Updated X minutes ago</span>`
  (can also read "Updated X hours ago" or "Updated 1 minute ago")
- **Karats:** 24K, 22K, 21K, 18K, 14K
- **Currency:** AED only — we convert to the user's currency via FX rates

## Current state (what exists, what is broken)

### `src/lib/prices.ts` — EXISTS, HAS BUGS
- `scrapeDubaiRetail()`, `getDubaiRetailPrices()`, `getDubaiRetailDisplayPrices()`,
  types `RetailKarat` / `DubaiRetailData` / `RetailDisplayPayload` / `RetailDisplayPrices` all added.
- 🔴 **BUG 1 — dead regex.** `priceRe = /(\d+)K\s+Gold.*?AED\s+([\d,]+...)/g`
  has no `s` (dotAll) flag, but the karat name and price are on separate lines.
  `.*?` cannot cross `\n`, so it matches nothing and the function throws on every
  call. Retail is always `null`. **Fix:** add the `s` flag (and/or anchor on the
  span class names). Must be proven by a unit test against a real fixture.
- 🔴 **BUG 2 — duplicate snapshot race.** `getDubaiRetailDisplayPrices()` calls
  `getPriceContext()` internally, and the page *also* calls it via
  `getDisplayPrices()` inside the same `Promise.all`. When the snapshot is stale
  both insert a row and both hit gold-api + FX. **Fix:** do not call
  `getPriceContext()` a second time. Options: (a) a lightweight
  `getLatestFxRates()` that reads the newest snapshot's fxRates WITHOUT the
  refresh/insert side effect, or (b) have the page fetch context once and pass
  fxRates into a pure retail-conversion helper. Prefer (b) — no hidden reads.

### `src/app/(site)/page.tsx` and `src/app/(site)/en/page.tsx` — EXISTS
- Both call `getDubaiRetailDisplayPrices()` in `Promise.all` and pass
  `retailPayload` to `SiteContent`. This is what causes BUG 2; adjust when BUG 2
  is fixed (page fetches context once, passes fxRates to the retail helper).

### `src/app/(site)/SiteContent.tsx` — PARTIAL, DO NOT TRUST
- Import of `RetailDisplayPayload` / `RetailKarat`, `PriceSource` type,
  `retailPayload` prop, `source` state, `useEffect` localStorage read, and
  `handleSourceChange` are added.
- 🔴 **BUG 3 — wrong default.** Spec requires default = Dubai Retail *when
  available*. Current `useEffect` only switches to retail if localStorage already
  says so, so first-time visitors get spot. **Fix:** initial source =
  `retailPayload ? "dubai-retail" : "spot"`, then override from localStorage
  after mount (guard against hydration mismatch — see below).
- ⚠️ No dropdown UI yet. `isRetail`, `handleSourceChange`, `RetailKarat` are
  currently unused (lint warnings).
- ⚠️ The rejected edit tried to fork `data` into `spotData`/`retailData` with
  parallel rows/timestamps/karat lists. **Do not do that.** Use the normalized
  approach in Build Order step 4.

## Target design

### Normalized display model (the key simplification)

Both sources reduce to ONE shape the JSX consumes:

```ts
interface NormalizedView {
  rows: { karat: string; perGram: number; perOunce: number }[]; // string karat, NOT Carat
  karats: string[];        // ["24","22","21","18"] or ["24","22","21","18","14"]
  timestamp: string;       // ISO — spot fetchedAt OR retail sourceUpdatedAt
  isStale: boolean;
  attribution: string;     // source line for the footer/price area
  change: PriceChange | null; // spot change; null for retail (see quirk)
}
```

- Build `view` with a `useMemo` keyed on `[source, currency, retailPayload, payload]`.
- `activeCarat` stays typed `Carat` and the karat selector state is separate.
  When retail is active and the user is on 14K, that is a **local string**
  (`activeKarat: string`), not `Carat`. Keep `activeCarat: Carat` only for the
  sparkline / spot math; introduce `activeKarat: string` for the price table
  selector. When switching source to spot while `activeKarat === "14"`, clamp
  back to "24". The sparkline always uses a `Carat` (clamp "14" → "24" for it).
- The sparkline, 30-day, and cheapest-day stay **spot-based always** (unchanged).

### Dropdown (source selector)

- Placement: near the currency chip / price table header, right-aligned.
- Options: "International Spot" / "Dubai Retail (DJG)" (AR equivalents via `strings`).
- Only render the dropdown when `retailPayload != null`. If retail is null the
  page looks exactly like today (spot only) — zero regression.
- On change: set state, `localStorage.setItem("gold24_price_source", ...)`,
  `track("source_switch", {...})`.
- Persist across visits; apply stored preference AFTER mount to avoid hydration
  mismatch (render server default first, reconcile in `useEffect`).

### Strings to add (both `page.tsx` files)

Add to the `strings` object + `SiteStrings` interface:
- `sourceLabel` (e.g. "Price source" / "مصدر السعر")
- `sourceSpot` (e.g. "International Spot" / "السعر العالمي")
- `sourceRetail` (e.g. "Dubai Retail (DJG)" / "سعر دبي للمجوهرات")
- `sourceAttribution` map or two fields for the footer source line per source.

### Fallback behavior

- `retailPayload === null` (never scraped, or >6h stale, or parse fail): dropdown
  hidden, spot only, no regression.
- Retail data 2–6h old: still shown, stale dot on timestamp.
- Spot always works (own failover chain), remains default fallback.

### Accepted quirk

When Dubai Retail is selected, the "since yesterday" badge / sparkline /
cheapest-day remain spot-based. Calibrated spot ≈ retail so numbers are close.
If confusing in practice, add a small "vs. international spot" note on the badge.
Do NOT try to compute retail deltas (no retail history stored).

## What this does NOT change (verified)

- WhatsApp bot — uses `getPriceContext()` directly, untouched.
- Daily-pack cron & OG image — call `getDisplayPrices()` no-args, byte-identical.
- `vercel.json` — no new cron (Hobby = daily only; hourly fails deploy). Lazy refresh instead.
- `price_snapshots` table — spot only.
- Calibration premium — spot only (retail IS the retail price).
- `settings` table — new key `dubai_retail_prices`; no collision with `calibration`.

## Build Order (stop + ask after each item)

1. **Capture a real HTML fixture + write the parser test.**
   Save the actual `data` HTML fragment (multi-line) to a test fixture. Write
   `prices.test.ts` cases: parses all 5 karats incl. 14K; parses
   "Updated N minutes ago" and "Updated N hours ago" and "1 minute ago" into a
   timestamp; throws on a garbage fragment. Run — the current regex must FAIL
   these (proves BUG 1).
2. **Fix the parser (BUG 1).** Make the tests from step 1 pass. Add `s` flag /
   anchor on span classes. Re-run: green.
3. **Fix the snapshot race (BUG 2).** Remove the second `getPriceContext()` call.
   Page fetches context once; pass fxRates into a pure retail conversion helper.
   Verify only one snapshot row is written per stale render (check logs / count).
4. **SiteContent: normalized view + dropdown + BUG 3 default.** Introduce
   `NormalizedView`, `activeKarat: string` with clamp logic, the dropdown (only
   when retail present), correct default (retail when available), localStorage
   after mount. Remove the now-unused forked scaffolding. No `Carat` widening.
5. **Add the `strings` (both pages) + attribution wiring.**
6. **Verify in browser (dev server).** Dropdown toggles; 14K row appears ONLY for
   retail; switching retail→spot on 14K clamps to 24K; localStorage persists;
   retail-null path renders spot-only with no dropdown; AR + EN both fine.
   Confirm bot/OG/daily-pack code paths untouched (grep, no behavior change).
7. **Typecheck + full test run + lint.** `tsc`, `vitest`, lint all clean.

## Progress-logging protocol

After each Build Order item: append a short dated line to `docs/progress.md`
under a "Dubai Retail Source" section (what landed, any surprise), then stop and
ask the user to continue, stating the next item name and remaining count.
