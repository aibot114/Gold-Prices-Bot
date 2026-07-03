# Gold Prices Bot — Progress

## Last completed (2026-07-03)
- Brainstorming session done; design approved.
- Spec written: `docs/specs/gold-bot-v1-spec.md` (read this first — all decisions are there).

## Next up
1. Planning mode: turn the spec into a step-by-step implementation plan.
2. Scaffold Next.js app on Vercel + Neon Postgres.
3. WhatsApp Cloud API webhook (verify + echo) against Meta test number.
4. Price cron + prices flow → currency flow → shops-near-me flow → admin dashboard.

## Blockers / user tasks
- User must add the WhatsApp product to their existing Meta Business account and
  grab the free test number (needed before end-to-end testing).
- API keys to obtain: gold spot API, FX API, Google Places.

## Key constraints (don't violate)
- No LLM in v1 — menu-driven only.
- Never store exact user coordinates; analytics are aggregate-only.
- No raw phone/location data resale — aggregate insights + sponsored placement instead.
