# PHASE 7.22 — PUBLIC API & WEBHOOKS FOUNDATION

**Date:** 2026-08-17  
**Stop:** Phase 7.23 was not started.

Owner-scoped webhook registry, simulated test delivery (no outbound HTTP), hashed integration API tokens, usage counts. Payment webhook files were not modified.

`node test/phase7-22-webhooks-tests.js` → **10 passed, 0 failed**

Maturity: **97 / 100**

---

## Files added

- `src/modules/integrations/integrations-core-routes.js`
- `test/phase7-22-webhooks-tests.js`
- `PHASE7_22_WEBHOOKS_REPORT.md`

## Files modified

- `server.js` — require + mount `integrationsCoreRoutes`

## Routes added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/webhooks` | Bearer | Register URL + event_type; max 20; secret returned once |
| GET | `/api/webhooks` | Bearer | Own list; secret omitted |
| POST | `/api/webhooks/:id/test` | Bearer | Insert `sent` event; no HTTP call |
| DELETE | `/api/webhooks/:id` | Bearer | Owner delete + event rows |
| POST | `/api/api-tokens` | Bearer | Raw token once; hash stored; max 10 |
| GET | `/api/api-tokens` | Bearer | Prefix only |
| DELETE | `/api/api-tokens/:id` | Bearer | Owner delete |
| GET | `/api/api-tokens/usage` | Bearer | token_count, webhook_count, event_count |

## Remaining debt

- No real outbound delivery, retries, or signature verification on receive.
- Events/tokens use `integration_webhook_events` and `integration_api_tokens` because payment `webhook_events` and mobile `api_tokens` already exist.
- Webhook `secret` is stored plaintext (returned only on create).
- Separate from Phase 7.16 developer API keys.

---

PHASE 7.22 COMPLETE. Stopped.
