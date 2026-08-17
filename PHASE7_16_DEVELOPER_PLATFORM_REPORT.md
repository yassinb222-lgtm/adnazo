# PHASE 7.16 — PUBLIC API & DEVELOPER PLATFORM

**Date:** 2026-08-17  
**Stop:** Phase 7.17 was not started.

Minimal developer platform: hashed API keys, owner-scoped apps, usage (30 days), per-key rate limit (1000 / 24h), static docs JSON. No billing, OAuth, SDKs, webhooks, or monetization.

`node test/phase7-16-developer-platform-tests.js` → **9 passed, 0 failed**

Maturity: **91 / 100**

---

## 1. Files added

- `src/modules/developers/developer-platform-core-routes.js`
- `test/phase7-16-developer-platform-tests.js`
- `PHASE7_16_DEVELOPER_PLATFORM_REPORT.md`

## 2. Files modified

- `server.js` — require + mount developer console routes and `apiKeyMiddleware` (no-op unless `X-API-Key` is present)

D1, D2 Steps 1–12, financial/payment, subscription, and webhook modules were not modified.

## 3. Tables

**developer_apps** — `id`, `user_id`, `name`, `description`, `created_at`, `updated_at`  
**api_keys** — `id`, `app_id`, `user_id`, `key_hash` (SHA-256, unique), `key_prefix`, `created_at`, `revoked_at`  
**api_usage_logs** — `id`, `key_id`, `app_id`, `user_id`, `path`, `method`, `status`, `created_at`

## 4. Routes added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/developers/apps` | Bearer | Create app; max 20/user → `app_limit_reached` |
| GET | `/api/developers/apps` | Bearer | Owner list; admin sees all |
| POST | `/api/developers/apps/:id/keys` | Bearer | Issue key once (`amk_…`); max 5 active/app → `key_limit_reached` |
| DELETE | `/api/developers/keys/:id` | Bearer | Soft-revoke; owner or admin |
| GET | `/api/developers/usage` | Bearer | Last 30 days; owner-scoped; admin override |
| GET | `/api/developers/docs` | Bearer | Static docs + `rate_limit.requests_per_day: 1000` |

`X-API-Key` middleware: invalid → 401; ≥1000 requests in rolling 24h → 429 `rate_limit_exceeded`; logs on `res.finish`.

## 5. Tests added

`test/phase7-16-developer-platform-tests.js` (9):

1. Unauthenticated access blocked  
2. Create and list own apps  
3. App limit of 20  
4. Raw key returned once; hash stored only  
5. Key limit of 5  
6. Owner delete vs other-user 403  
7. Usage last 30 days and owner-scoped  
8. Docs endpoint  
9. API key rate limit 429  

## 6. Remaining debt

- No key scopes, rotation UI, or recovery of the raw secret after creation (by design).
- Docs are static JSON, not OpenAPI.
- Rate limit is a SQLite COUNT per key over 24h (not distributed).
- `api_usage_logs` has no retention job.
- Public API consumers are not mapped into `req.user`; JWT console and `X-API-Key` remain separate.

## 7. Next

Wait for Phase 7.17. Do not start it.

---

PHASE 7.16 COMPLETE. Stopped.
