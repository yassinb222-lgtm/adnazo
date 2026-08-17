# PHASE 7.19 — AD ALERTS / SAVED SEARCH MONITORING

**Date:** 2026-08-17  
**Stop:** Phase 7.20 was not started.

Alert rules stored against owned saved searches. Config only: no matching, email, push, workers, or cron.

`node test/phase7-19-alerts-tests.js` → **10 passed, 0 failed**

Maturity: **94 / 100**

---

## Files added

- `src/modules/alerts/alerts-core-routes.js`
- `test/phase7-19-alerts-tests.js`
- `PHASE7_19_ALERTS_REPORT.md`

## Files modified

- `server.js` — require + mount `alertsCoreRoutes`

## Routes added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/alerts` | Bearer | Create; saved search must be owned; max 50 → `alert_limit_reached` |
| GET | `/api/alerts` | Bearer | Own alerts only |
| PATCH | `/api/alerts/:id` | Bearer | Enable/disable; owner only |
| DELETE | `/api/alerts/:id` | Bearer | Delete; owner only |

## Remaining debt

- No matching engine or notification delivery (by design).
- Orphan alerts if a saved search is deleted (no FK cascade).
- `enabled` is the only PATCH field.

---

PHASE 7.19 COMPLETE. Stopped.
