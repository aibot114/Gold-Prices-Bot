# Gold Prices Bot — Progress

## Last completed (2026-07-03)
- v1 fully built AND deployed to production: https://gold-prices-bot.vercel.app
- Spec: `docs/specs/gold-bot-v1-spec.md` · Plan executed per approved rev 2.
- Price engine calibrated against uaegoldprices.com — 0.09% diff on all carats (`npm run calibrate`).
- 13 unit tests passing (`npm test`). Local webhook E2E verified: user upsert, dedupe,
  language/currency flows, location → "Dubai" area label, price snapshot lazy refresh.
- Admin dashboard live at /admin (aggregates: users, activity, currencies, languages, shop areas).
- Vercel prod env has WHATSAPP_VERIFY_TOKEN + ADMIN_PASSWORD (values also in .env.development.local).

## Next up (blocked on user — Meta setup)
1. In Meta Business: add WhatsApp product to an app, get test number + access token + phone number ID + app secret.
2. Add to Vercel prod env: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET → redeploy (`vercel deploy --prod --yes`).
3. Configure webhook in Meta: callback https://gold-prices-bot.vercel.app/api/whatsapp/webhook, verify token from .env.development.local (WHATSAPP_VERIFY_TOKEN_PROD), subscribe to `messages`.
4. E2E from user's phone through all flows; confirm events in /admin.

## Key facts
- Stack: Next.js App Router + Neon (Drizzle) on Vercel; no cron — lazy 5-min price refresh.
- Test data in DB from local E2E (user 971500000001) — can be deleted before launch.
- `npx tsx scripts/db-peek.ts` shows raw DB contents.
- v1.1 backlog in spec: LLM layer, broadcasts, alerts, shop directory, share cards, landing page (separate build).
