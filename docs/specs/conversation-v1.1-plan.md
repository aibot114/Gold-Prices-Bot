# Conversation v1.1 Plan — reliability + conversational polish

Context (2026-07-04): During phone E2E, all bot replies stopped after the AED currency pick.
Root cause was NOT router logic — DB events show every inbound message was processed
(currency_changed→AED, menu_shown for "Ok", prices_viewed). Every outbound send failed at
Meta with error **131037: "WhatsApp provided number needs display name approval"**, and
`send()` in `src/lib/whatsapp.ts` logs the error but reports success, so the user saw dead air.

## 0. Unblock (user action, Meta dashboard — no code)
Confirmed diagnosis (2026-07-04): number is `account_mode: LIVE` with display name
"Gold24Price" in `name_status: AVAILABLE_WITHOUT_REVIEW`. LIVE mode requires an APPROVED
display name for every send → 131037. Dashboard shows green because phone verification and
quality are fine; the name review is a separate state not surfaced there.
- Fix: WhatsApp Manager → Account tools → Phone numbers → Gold24Price → edit Display name →
  resubmit the same name to trigger review. Sends resume automatically once APPROVED.
- Note: two-step PIN is enabled on the number (`is_pin_enabled: true`); PIN is needed for any
  future /register call — keep it recorded.
- Longer term: test numbers are dev-only; plan a real number + approved display name before launch.

## 1. Reliability — a send failure must never be silent (root-cause class)
1. `send()` returns success/failure (or throws) instead of swallowing errors.
   - Log a `send_failed` event (new event type) with the Graph error code → visible in /admin.
2. Webhook: dedupe row is currently inserted BEFORE handling. If handling/sending fails,
   Meta's retry is skipped and the message is lost forever. Fix: on handler failure, delete
   the dedupe row so Meta's redelivery gets reprocessed (bounded — Meta retries with backoff).
3. One retry with small delay inside `send()` for transient (5xx / rate-limit) errors;
   permanent errors (131037, token) fail fast and log.
4. `buildPriceCard` throw path ("No price data available") → catch in router, send apology
   text ("prices are briefly unavailable, try again in a minute") + menu. Never throw to silence.

Verify: unit test send() failure logs event + throws; webhook test replays a message whose
first handling failed and confirms it is reprocessed.

## 2. Conversation quality — cover every scenario, no dead ends

State machine is intentionally stateless (every message resolves fresh). Keep that; fix the gaps:

1. **Language is a one-way door (real dead end).** Language buttons only appear for brand-new
   users; the 3-button menu (WhatsApp max) has no language option. Fix: recognize free-text
   commands in the fallback — "ar"/"عربي"/"arabic"→ switch to ar; "en"/"english" → en;
   add a one-line hint on the menu: "Type *EN* / *عربي* to switch language."
2. **New user who types instead of tapping the language picker** silently defaults to English
   and never sees the picker again. Fix: nullable/flagged language; until set, re-show picker
   once (auto-set to ar if the message contains Arabic script, then confirm).
3. **Currency confirmation = two messages** ("✅ Currency set to AED" + separate card).
   Merge: send the price card directly with header "✅ AED saved — here are today's prices",
   with menu buttons attached. One message, clear closure, proves the change took effect.
4. **"Ok"/"thanks"/"شكرا" gets the cold full menu.** Add a tiny acknowledgment set: reply
   "👍 Anytime! Tap a button below whenever you need prices." + menu buttons (same message,
   warmer body). Keeps the media-equation courtesy without a real NLU layer.
5. **Media (image/audio/sticker/document)** falls to the generic menu with no acknowledgment.
   Prefix the fallback body for these types: "I can only read text and shared locations." + menu.
6. **Shops flow half-state:** after "Shops Near Me" the bot asks for a location; if the user
   replies with text (e.g. "Deira"), the fallback menu discards their intent. v1.1-lite fix:
   if the previous outbound was the location prompt (single lastPromptType column on users),
   respond to text with "I need a shared location 📎 → Location — or tap a button below" + menu.
   (Full area-name lookup stays in the LLM backlog.)
7. **First-menu expectation setting:** after language choice, the first menu should say what
   the bot does: "I track live UAE gold prices (24/22/21/18K) in your currency and find shops
   near you." — first message forms the mental model; menu alone doesn't.
8. **Unknown `cur_` code** currently falls through to the plain menu — fine, but add the
   currency list again instead, since the user was clearly mid-currency-change.
9. **Shops copy (user-requested):** "Share your location and I'll find *top rated* gold shops
   near you" (en+ar), and change the Maps query to "best rated gold shops" for incentive.

Persona guardrails (existing tone is good): helpful, concise, one idea per message, emoji as
signpost not decoration; every reply ends with buttons or an explicit next step — no message
should ever leave the user without an obvious action.

## 3. Price card v2 + growth (decided with user 2026-07-04)
1. **Remove the making-charges trust line** — no estimations we can't stand behind.
2. **Layout** (per-gram for ALL currencies incl. USD — decided):
   ```
   🥇 Gold Prices — AED
   as of 4 Jul, 2:18 AM (UAE)

   24K: AED 502.11/g
   22K: AED 460.27/g
   21K: AED 439.35/g
   18K: AED 376.58/g

   📈 +0.34% (+1.70 AED on 24K) since yesterday

   📡 Live global spot rates (XAU/USD)
   🔗 wa.me/971524013502
   ```
3. **24h anchor:** once-daily Vercel cron snapshots prices so the since-yesterday line always
   has a comparison point (lazy 5-min refresh unchanged for current prices).
4. **Share/viral loop:** the wa.me footer link opens the bot chat with "hi" pre-filled
   (`?text=hi`) — one tap to trigger. No periodic "forward this" nudge (keep text minimal);
   the footer alone carries the loop on every forward/screenshot.
5. **Source note:** frame as "live global spot rates (XAU/USD)" — honest (it's why we match
   uaegoldprices.com within 0.09%) and more credible than naming unknown API providers.

Phase 2 (scope later, user-confirmed): WhatsApp Channel (no official posting API — manual
posts only), landing page with click-to-chat + QR, share-card images, daily price alerts
(needs template approval; TIER_250 until business verification).

## 4. Verification plan
- Unit: router table test — every (message type × user state) cell asserts at least one
  outbound send is attempted (no silent returns).
- E2E from phone after display-name approval: language switch via text, currency change,
  "Ok", sticker, text after shops prompt, brand-new user typing "hi" twice.
- /admin shows zero send_failed events during the E2E pass.

## Out of scope (unchanged v1.1+ backlog)
LLM free-text layer, broadcasts, shop directory — plus the Phase 2 growth items listed in §3.
